const assert = require("node:assert/strict");
const path = require("node:path");

const {
  initializeApp,
  deleteApp,
} = require("firebase/app");

const {
  getAuth,
  signInWithEmailAndPassword,
} = require("firebase/auth");

const {
  getFirestore,
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  terminate,
} = require("firebase/firestore");

process.loadEnvFile(path.join(__dirname, ".env.local"));

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const clients = [];
let passed = 0;

function createClient(name) {
  const app = initializeApp(config, name);

  const client = {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
  };

  clients.push(client);
  return client;
}

async function expectDenied(name, operation) {
  await assert.rejects(
    operation,
    (error) => error.code === "permission-denied",
    name,
  );

  passed++;
  console.log(`PASS — ${name}`);
}

function todayInDhaka() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type) =>
    parts.find((part) => part.type === type).value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function main() {
  const owner = createClient("security-owner");
  const member = createClient("security-member");
  const anonymous = createClient("security-anonymous");

  await signInWithEmailAndPassword(
    owner.auth,
    process.env.PF_OWNER_EMAIL,
    process.env.PF_OWNER_PASSWORD,
  );

  await signInWithEmailAndPassword(
    member.auth,
    process.env.PF_MEMBER_EMAIL,
    process.env.PF_MEMBER_PASSWORD,
  );

  const ownerUid = owner.auth.currentUser.uid;
  const memberUid = member.auth.currentUser.uid;

  const ownerMembership = (
    await getDocFromServer(
      doc(owner.db, "memberships", ownerUid),
    )
  ).data();

  const memberMembership = (
    await getDocFromServer(
      doc(member.db, "memberships", memberUid),
    )
  ).data();

  assert.equal(ownerMembership.role, "owner");
  assert.equal(memberMembership.role, "member");

  const workspaceId = ownerMembership.workspaceId;

  assert.equal(
    memberMembership.workspaceId,
    workspaceId,
  );

  console.log("Test workspace and accounts verified.");

  const workspace = ["workspaces", workspaceId];
  const budgetPath = [...workspace, "budgets", "2026-12"];

  const budget = (
    await getDocFromServer(
      doc(owner.db, ...budgetPath),
    )
  ).data();

  assert.ok(budget);

  const payments = await getDocsFromServer(
    collection(owner.db, ...workspace, "fixedPayments"),
  );

  const paidDocument = payments.docs.find(
    (item) => item.data().budgetMonth === "2026-12",
  );

  assert.ok(paidDocument, "A paid test item is required.");

  const paid = paidDocument.data();

  const paidItemRef = doc(
    owner.db,
    ...budgetPath,
    "fixedItems",
    paid.fixedItemId,
  );

  const paidItem = (
    await getDocFromServer(paidItemRef)
  ).data();

  const funds = await getDocsFromServer(
    collection(owner.db, ...workspace, "funds"),
  );

  const availableFund = funds.docs.find(
    (item) =>
      item.data().amount > item.data().spentAmount,
  );

  assert.ok(
    availableFund,
    "A test fund with available balance is required.",
  );

  const fund = availableFund.data();

  const date = todayInDhaka();

  const nextDate = new Date(`${date}T00:00:00Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);

  const tomorrow = nextDate.toISOString().slice(0, 10);

  await expectDenied(
    "Unauthenticated budget access",
    () =>
      getDocFromServer(
        doc(anonymous.db, ...budgetPath),
      ),
  );

  await expectDenied(
    "Unauthenticated fund access",
    () =>
      getDocsFromServer(
        collection(
          anonymous.db,
          ...workspace,
          "funds",
        ),
      ),
  );

  await expectDenied(
    "Member modifies owner-only budget",
    () =>
      updateDoc(
        doc(member.db, ...budgetPath),
        {
          variableAmount: budget.variableAmount + 1,
          updatedBy: memberUid,
          updatedAt: serverTimestamp(),
        },
      ),
  );

  await expectDenied(
    "Owner modifies a paid fixed expense",
    () =>
      updateDoc(paidItemRef, {
        amount: paidItem.amount + 1,
        updatedBy: ownerUid,
        updatedAt: serverTimestamp(),
      }),
  );

  await expectDenied(
    "Owner removes a paid fixed expense",
    () => deleteDoc(paidItemRef),
  );

  await expectDenied(
    "Duplicate fixed expense payment",
    () =>
      setDoc(paidDocument.ref, {
        ...paid,
        createdBy: ownerUid,
        createdAt: serverTimestamp(),
      }),
  );

  const expenseRef = doc(
    collection(
      owner.db,
      ...workspace,
      "variableExpenses",
    ),
  );

  const expense = {
    id: expenseRef.id,
    entryId: expenseRef.id,
    workspaceId,
    date,
    itemName: "Security test expense",
    fundId: fund.id,
    amount: 1,
    createdBy: ownerUid,
    createdAt: serverTimestamp(),
  };

  await expectDenied(
    "Standalone fund deduction without expense",
    () =>
      updateDoc(availableFund.ref, {
        spentAmount: fund.spentAmount + 1,
        lastExpenseId: expenseRef.id,
      }),
  );

  await expectDenied(
    "Standalone expense without fund deduction",
    () => setDoc(expenseRef, expense),
  );

  const futureFundRef = doc(
    collection(owner.db, ...workspace, "funds"),
  );

  await expectDenied(
    "Future-dated fund addition",
    () =>
      setDoc(futureFundRef, {
        id: futureFundRef.id,
        workspaceId,
        date: tomorrow,
        label: "Security test fund",
        amount: 1,
        spentAmount: 0,
        lastExpenseId: null,
        createdBy: ownerUid,
        createdAt: serverTimestamp(),
      }),
  );

  await expectDenied(
    "Future-dated expense with atomic fund deduction",
    () => {
      const batch = writeBatch(owner.db);

      batch.set(expenseRef, {
        ...expense,
        date: tomorrow,
      });

      batch.update(availableFund.ref, {
        spentAmount: fund.spentAmount + 1,
        lastExpenseId: expenseRef.id,
      });

      return batch.commit();
    },
  );

  const currentFund = (
    await getDocFromServer(availableFund.ref)
  ).data();

  assert.equal(
    currentFund.spentAmount,
    fund.spentAmount,
    "Fund balance changed during a rejected operation.",
  );

  passed++;
  console.log("PASS — Rejected operations preserved fund balance");

  console.log(`\nSecurity verification: ${passed}/11 passed.`);
}

main()
  .catch((error) => {
    console.error("SECURITY TEST FAILED:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled(
      clients.map(async (client) => {
        await terminate(client.db);
        await deleteApp(client.app);
      }),
    );
  });