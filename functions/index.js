const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

exports.resetExpiredFlashSales = functions.pubsub
  .schedule("every 1 minutes")
  .timeZone("Asia/Dhaka")
  .onRun(async () => {
    const db = admin.firestore();
    const now = admin.firestore.Timestamp.now();

    // 1️⃣ Expired flash sales
    const expiredSnap = await db
      .collection("products")
      .where("flashSell", "==", true)
      .where("flash-expire", "<=", now)
      .get();

    // 2️⃣ Broken flash sales (flashExpire == null)
    const nullExpireSnap = await db
      .collection("products")
      .where("flashSell", "==", true)
      .where("flash-expire", "==", null)
      .get();

    const docs = [...expiredSnap.docs, ...nullExpireSnap.docs];

    if (docs.length === 0) {
      console.log("No flash sales to reset.");
      return null;
    }

    // Remove duplicates (safety)
    const uniqueDocs = new Map();
    docs.forEach(doc => uniqueDocs.set(doc.id, doc));

    const finalDocs = Array.from(uniqueDocs.values());

    for (let i = 0; i < finalDocs.length; i += 450) {
      const batch = db.batch();

      finalDocs.slice(i, i + 450).forEach(doc => {
        const data = doc.data();

        batch.update(doc.ref, {
          flashSell: false,
          price: data.oldPrice ?? data.price,
          oldPrice: admin.firestore.FieldValue.delete(),
          "flash-expire": admin.firestore.FieldValue.delete(),
        });
      });

      await batch.commit();
    }

    console.log(`Reset ${finalDocs.length} flash sales`);
    return null;
  });
