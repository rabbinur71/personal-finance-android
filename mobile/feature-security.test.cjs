const assert = require("node:assert/strict");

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
} = require("firebase/firestore");

const {
  generateLoanDueDates,
} = require("./node_modules/.cache/personal-finance/domain/loanSchedule.js");

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

if (config.projectId !== "personalfinance-test") {
  throw new Error("Refusing to test against a non-test project.");
}

const apps = [];
let passed = 0;

function client(name) {
  const app = initializeApp(config, name);

  apps.push(app);

  return {
    auth: getAuth(app),
    db: getFirestore(app),
  };
}

function today() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

async function check(name, operation) {
  await operation();
  passed++;
  console.log(`PASS — ${name}`);
}

async function denied(operation) {
  await assert.rejects(operation, (error) =>
    error.code === "permission-denied",
  );
}

async function createLoan(db, uid, count) {
  const loanRef = doc(
    collection(db, "users", uid, "loans"),
  );

  const date = today();
  const dates = generateLoanDueDates(
    date,
    count,
    "monthly",
  );

  const amount = 10000;
  const total = amount * count;
  const batch = writeBatch(db);

  batch.set(loanRef, {
    id: loanRef.id,
    ownerUserId: uid,
    createdAt: serverTimestamp(),
    type: "cash",
    direction: "received",
    personName: "Security test",
    loanDate: date,
    principalAmount: total,
    totalRepayable: total,
    installmentCount: count,
    repaymentFrequency: "monthly",
    interest: { mode: "none" },
  });

  for (let i = 0; i < count; i++) {
    const sequence = i + 1;
    const id = `${loanRef.id}_${sequence}`;

    batch.set(
      doc(db, "users", uid, "loanInstallments", id),
      {
        id,
        ownerUserId: uid,
        loanId: loanRef.id,
        sequence,
        dueDate: dates[i],
        amount,
        paidAmount: 0,
        lastPaymentId: null,
        createdAt: serverTimestamp(),
      },
    );
  }

  await batch.commit();

  return loanRef.id;
}

async function main() {
  const owner = client("feature-owner");
  const member = client("feature-member");
  const anonymous = client("feature-anonymous");

  const ownerResult = await signInWithEmailAndPassword(
    owner.auth,
    process.env.PF_TEST_OWNER_EMAIL,
    process.env.PF_TEST_OWNER_PASSWORD,
  );

  const memberResult = await signInWithEmailAndPassword(
    member.auth,
    process.env.PF_TEST_MEMBER_EMAIL,
    process.env.PF_TEST_MEMBER_PASSWORD,
  );

  const ownerUid = ownerResult.user.uid;
  const memberUid = memberResult.user.uid;

  assert.equal(ownerResult.user.emailVerified, true);
  assert.equal(memberResult.user.emailVerified, true);

  const ownerMembership = await getDocFromServer(
    doc(owner.db, "memberships", ownerUid),
  );

  const memberMembership = await getDocFromServer(
    doc(member.db, "memberships", memberUid),
  );

  const workspaceId = ownerMembership.data().workspaceId;

  assert.equal(ownerMembership.data().role, "owner");
  assert.equal(memberMembership.data().role, "member");
  assert.equal(
    memberMembership.data().workspaceId,
    workspaceId,
  );

  console.log("Isolated test accounts verified.");

  let ownerLoan;
  let memberLoan;

  await check("Owner creates a private loan", async () => {
    ownerLoan = await createLoan(owner.db, ownerUid, 2);
  });

  await check("Member creates a private loan", async () => {
    memberLoan = await createLoan(member.db, memberUid, 2);
  });

  await check("Member cannot read owner's loan", () =>
    denied(() =>
      getDocFromServer(
        doc(member.db, "users", ownerUid, "loans", ownerLoan),
      ),
    ),
  );

  await check("Owner cannot read member's loan", () =>
    denied(() =>
      getDocFromServer(
        doc(owner.db, "users", memberUid, "loans", memberLoan),
      ),
    ),
  );

  await check("Private collection enumeration rejected", () =>
    denied(() =>
      getDocsFromServer(
        collection(member.db, "users", ownerUid, "loans"),
      ),
    ),
  );

  await check("Unauthenticated loan access rejected", () =>
    denied(() =>
      getDocFromServer(
        doc(anonymous.db, "users", ownerUid, "loans", ownerLoan),
      ),
    ),
  );

  const installmentId = `${ownerLoan}_1`;

  const installmentRef = doc(
    owner.db,
    "users",
    ownerUid,
    "loanInstallments",
    installmentId,
  );

  const paymentRef = doc(
    collection(owner.db, "users", ownerUid, "loanPayments"),
  );

  const paymentData = {
    id: paymentRef.id,
    ownerUserId: ownerUid,
    loanId: ownerLoan,
    installmentId,
    date: today(),
    amount: 3000,
    createdAt: serverTimestamp(),
  };

  await check("Standalone loan payment rejected", () =>
    denied(() => setDoc(paymentRef, paymentData)),
  );

  await check("Standalone balance update rejected", () =>
    denied(() =>
      updateDoc(installmentRef, {
        paidAmount: 3000,
        lastPaymentId: paymentRef.id,
      }),
    ),
  );

  await check("Atomic partial repayment accepted", async () => {
    const batch = writeBatch(owner.db);

    batch.set(paymentRef, paymentData);

    batch.update(installmentRef, {
      paidAmount: 3000,
      lastPaymentId: paymentRef.id,
    });

    await batch.commit();

    assert.equal(
      (await getDocFromServer(installmentRef)).data().paidAmount,
      3000,
    );
  });

  await check("Overpayment rejected", async () => {
    const extra = doc(
      collection(owner.db, "users", ownerUid, "loanPayments"),
    );

    const batch = writeBatch(owner.db);

    batch.set(extra, {
      ...paymentData,
      id: extra.id,
      amount: 8000,
    });

    batch.update(installmentRef, {
      paidAmount: 11000,
      lastPaymentId: extra.id,
    });

    await denied(() => batch.commit());

    assert.equal(
      (await getDocFromServer(installmentRef)).data().paidAmount,
      3000,
    );
  });

  await check("Repayment records cannot be rewritten", () =>
    denied(() => updateDoc(paymentRef, { amount: 1 })),
  );

  await check("480-installment loan creation", async () => {
    await createLoan(owner.db, ownerUid, 480);
  });

  const categoryRef = doc(
    collection(
      owner.db, "workspaces",
      workspaceId, "shoppingCategories",
    ),
  );

  await check("Owner creates shared shopping category", () =>
    setDoc(categoryRef, {
      id: categoryRef.id,
      workspaceId,
      name: "Security test category",
      createdBy: ownerUid,
      createdAt: serverTimestamp(),
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    }),
  );

  const listRef = doc(
    collection(
      member.db, "workspaces",
      workspaceId, "shoppingLists",
    ),
  );

  await check("Member creates shared shopping list", () =>
    setDoc(listRef, {
      id: listRef.id,
      workspaceId,
      categoryId: categoryRef.id,
      categoryName: "Security test category",
      date: today(),
      createdBy: memberUid,
      createdAt: serverTimestamp(),
      deletedAt: null,
      deletedBy: null,
    }),
  );

  const itemRef = doc(
    collection(
      owner.db, "workspaces",
      workspaceId, "shoppingItems",
    ),
  );

  await check("Owner adds an item to member's list", () =>
    setDoc(itemRef, {
      id: itemRef.id,
      workspaceId,
      listId: listRef.id,
      name: "Rice",
      quantity: "2 kg",
      status: "pending",
      createdBy: ownerUid,
      createdAt: serverTimestamp(),
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    }),
  );

  const memberItemRef = doc(
    member.db,
    "workspaces",
    workspaceId,
    "shoppingItems",
    itemRef.id,
  );

  await check("Member updates owner's shopping item", async () => {
    await updateDoc(memberItemRef, {
      status: "purchased",
      updatedBy: memberUid,
      updatedAt: serverTimestamp(),
    });

    assert.equal(
      (await getDocFromServer(itemRef)).data().status,
      "purchased",
    );
  });

  await check("Unauthorized shopping access rejected", () =>
    denied(() =>
      getDocFromServer(
        doc(
          anonymous.db,
          "workspaces",
          workspaceId,
          "shoppingLists",
          listRef.id,
        ),
      ),
    ),
  );

  await check("List deletion prevents item modifications", async () => {
    await updateDoc(listRef, {
      deletedBy: memberUid,
      deletedAt: serverTimestamp(),
    });

    await denied(() =>
      updateDoc(itemRef, {
        status: "pending",
        updatedBy: ownerUid,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  await check("Shopping list cleanup completes", async () => {
    await deleteDoc(memberItemRef);
    await deleteDoc(listRef);
    await deleteDoc(categoryRef);

    assert.equal(
      (await getDocFromServer(listRef)).exists(),
      false,
    );
  });
}

main()
  .then(() => {
    console.log(`\nFeature security verification: ${passed} passed.`);
  })
  .catch((error) => {
    console.error(`FAIL — ${error.code ?? error.message}`);
    console.error(`Passed before failure: ${passed}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
  });