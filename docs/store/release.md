# העלאה ל-Google Play: מה מוכן ומה עושים

נבדק מול דפי העזרה של Google ב-26.12.2026. המקורות בסוף.

## מה מוכן בריפו
| מה | איפה |
|---|---|
| אפליקציית אנדרואיד (Capacitor 8, מכוונת ל-Android 16, API 36) | `android/` |
| שם, תיאור קצר ותיאור מלא בעברית | `docs/store/listing/` |
| אייקון 512, תמונת נושא 1024×500, שמונה צילומי מסך | `docs/store/` |
| מדיניות פרטיות (חסרה בה כתובת לפניות) | `public/privacy.html` |
| בדיקת מוכנות | `npm run store:check` אחרי `npm run build:app` |
| בנייה בענן, בלי מחשב | GitHub, לשונית Actions, ‏`android` (אחרי מיזוג ל-main) |

## מה שונה באפליקציה מהאתר
גרסת החנות הראשונה עובדת כולה בטלפון ולא שולחת מידע. לכן אין בה:
- **חשבון ענן ו"הליגה של החברים".** הכניסה באתר היא בקישור למייל, והקישור לא חוזר לאפליקציה.
- **קבוצת ערב שישי.** קישור של חבר נפתח בדפדפן, ולכן הטבלה באפליקציה לא הייתה מתעדכנת. אפשר להוסיף אחרי שיש חשבון מפתח וטביעת אצבע של מפתח החתימה (App Links).
- **הקישור ל-PokerNash.** הוא מחשב התחשבנות בכסף אמיתי, והאפליקציה היא על כסף דמיוני.

מי ששיחק באתר יכול להעביר התקדמות עם קוד הגיבוי שבהגדרות.

## מה רק הלל יכול לעשות, לפי הסדר
1. ✅ **מזהה האפליקציה:** `com.pokerbear.trainer`, אושר 27.12.2026. אי אפשר לשנות אותו אחרי ההעלאה הראשונה.
2. **לבחור כתובת מייל לפניות.** היא תופיע בדף הפרטיות ובדף החנות, לעיני כולם. עדיף כתובת נפרדת מהאישית.
3. **לפתוח חשבון ב-Play Console.** תשלום חד-פעמי של 25$, ואימות זהות.
4. **לאשר את המיזוג ל-main.** רק אז דף הפרטיות יהיה זמין בכתובת הציבורית ש-Google דורשת.
5. **ליצור מפתח העלאה** ולשמור אותו עם הסיסמה במקום בטוח, לא בריפו ולא בצ'אט:
   ```
   keytool -genkeypair -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 upload.jks     # במק: base64 -i upload.jks
   ```
   ב-GitHub: ‏Settings ← Secrets and variables ← Actions. מוסיפים `ANDROID_KEYSTORE_BASE64` ו-`ANDROID_KEYSTORE_PASSWORD`. אם המפתח אובד, אפשר לבקש מ-Google איפוס של מפתח ההעלאה.
6. **להריץ את `android` ב-Actions** ולהוריד את `pokerbear-play-aab`.
7. **ליצור את האפליקציה ב-Play Console**, להעלות את ה-AAB ולמלא את הטפסים שלמטה.
8. **בדיקה סגורה.** בחשבון אישי חדש Google דורשת לפחות 12 בודקים שהצטרפו ונשארו 14 ימים רצופים, ורק אז אפשר לבקש גישה לפרסום.
9. **לבקש גישה לפרסום ולשלוח.**

## טיוטת תשובות לטפסים (הלל מאשר ושולח)
**Data safety**
- האם האפליקציה אוספת או משתפת מידע: לא. נבדק ב-`tests/smoke-app.mjs`: אפס בקשות החוצה בכל המסכים הראשיים.
- חשבון משתמש: אין, ולכן אין צורך בקישור למחיקת חשבון.

**App content**
- פרסומות: אין. כניסה עם סיסמה: אין.
- קהל יעד: 18 ומעלה בלבד.
- מוצרים פיננסיים, בריאות, חדשות: לא.

**דירוג תוכן (שאלון IARC)**
- הימורים בכסף אמיתי או בפרסים ששווים כסף: לא.
- הימורים מדומים: **כן**. יש פוקר עם צ'יפים. לא להסתיר את זה: תשובה לא נכונה יכולה להביא להסרה.
- אלימות, מין, שפה גסה, סמים: לא.
- תקשורת בין משתמשים, שיתוף מיקום, רכישות: לא.
- הדירוג עצמו נקבע אוטומטית בסוף השאלון, ויכול להיות גבוה במדינות מסוימות בגלל הפוקר.

**קטגוריה מוצעת:** משחק, קלפים (Card).

## לפני כל העלאה
- [ ] `versionName` ב-`android/app/build.gradle`. ה-`versionCode` עולה לבד ב-Actions.
- [ ] `npm run build:app`, ‏`node tests/smoke-app.mjs`, ‏`npm run store:check`: הכול עובר.
- [ ] בדיקה בטלפון אמיתי: התקנה, שיעור, יד בשולחן, כפתור חזרה, סיבוב מלא של סגירה ופתיחה, שיתוף, תזכורת, מצב טיסה.

## מקורות
- [רמת API](https://support.google.com/googleplay/android-developer/answer/11926878) · [12 בודקים, 14 ימים](https://support.google.com/googleplay/android-developer/answer/14151465) · [פתיחת חשבון ותשלום](https://support.google.com/googleplay/android-developer/answer/6112435)
- [הימורים](https://support.google.com/googleplay/android-developer/answer/9877032) · [פרטיות](https://support.google.com/googleplay/android-developer/answer/10144311) · [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) · [מידות תמונות](https://support.google.com/googleplay/android-developer/answer/9866151) · [איפוס מפתח](https://support.google.com/googleplay/android-developer/answer/9842756)
