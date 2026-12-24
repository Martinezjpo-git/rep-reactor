# Rep Reactor 1.7 • Google Play preparation

## Prepare two tracks

Use one Play Console app for com.repreactor.app. The Android phone build uses version code 640 and Wear OS uses 641. Both declare a foreground service of type health for the running workout, which Play asks you to describe under App content. Both target API 36. Check the package is available to your verified developer account and both codes exceed any previous uploads. Use new codes for future uploads. Add Wear OS under form factors and use its dedicated track. The watch requires a paired phone. The phone also asks for Nearby devices to read a measuring tape, declared `neverForLocation`, and uses NFC to write a tag. Never submit the helper installer, preview apps or unsigned files.

## Keep the keys separate

1. Back up the original keystore offline. Check the original app certificate with the local APK signer before planning updates. For existing installs to update through Play, enrol the original app signing key using the encrypted import instructions inside Play App Signing during first setup. A new Google-generated app key would change that identity. Keep both devices on the same signing identity. Check key eligibility in Console before enrolling.
2. For Play uploads use a separate RSA upload keystore. If needed run this once outside the repository using the JDK. Choose a unique password at the prompt and back it up securely.

    keytool -genkeypair -keystore reactor-upload.p12 -storetype PKCS12 -alias upload -keyalg RSA -keysize 3072 -sigalg SHA256withRSA -validity 10000

3. Extract the signing kit. Run Play-Windows.cmd or java Sign.java play. Select the upload key. Register upload.pem when requested. Use only the two signed AABs in play-upload-… for internal testing. For existing listings use the registered upload key. Never send private keys or passwords to chat or commit them. For direct installs use Sign-Windows.cmd or java Sign.java with the original key.
4. Enable Google Drive API, configure consent, test users and Android OAuth client for com.repreactor.app with the SHA-1 fingerprint of the Play **app signing** certificate from App integrity. Add a separate client for different sideload certificates. The upload certificate is only for uploads. Verify drive.file access and revocation. Gemini uses a separate user-supplied key.

## Before public release

- Replace placeholders in PRIVACY.md, review actual practices, publish a public, stable HTML page, and include its URL and publisher contact in the app and Console. Review the in-app privacy summary in English and Portuguese. Complete Data safety for both devices, accounting for Wear data transfer, Google services, optional Drive exports, Gemini summaries, automatic requests, notes, retention and deletion. Confirm Google's Health Connect limited-use rules and Gemini processing terms before enabling any public deployment. Do not send sensitive data to a free tier that may train on content. Restrict or disable transfers where compliance cannot be established.
- Submit Health apps and Health Connect declarations. Justify each permission with the matching feature in PRIVACY.md. Explain history for long-term reviews and background reads for opt-in morning reports. Document watch heart rate during visible workouts and motion for rep estimation. Remove unused permissions. Supply reviewer steps and recordings if requested. Check generated-content reporting and safety requirements for AI coaching.
- Complete content rating, ads, audience, app access, countries, support contact and developer verification. Include a non-medical disclaimer and encourage professional advice. Review asset rights and licenses. Supply a 512×512 icon, 1024×500 feature graphic, phone screenshots and real round Wear OS screenshots meeting current Console requirements.
- Suggested short description — Track strength sessions, review recovery and follow workouts on Wear OS.
- Test through internal tracks on Android 14–16 and a paired watch. Check fresh install and upgrade, permission denial and revocation, Health Connect imports, offline use, key removal, Drive and Gemini consent, notification privacy, background refresh, widget, exercise sync and replay, round-screen edges and back navigation. Run Play pre-launch reports, then complete any closed testing required by your account. Resolve Console warnings and recheck current API and policy deadlines before production.

## Rebuild from source

Use the SDK and tools in README.md plus the official bundletool-all-1.18.2.jar from https://github.com/google/bundletool/releases/tag/1.18.2. Set BUNDLETOOL to its absolute path.

    bash build.sh "$PWD/dist/phone.apk" phone release-inputs
    bash build.sh "$PWD/dist/watch.apk" wear release-inputs

These generate unsigned APK and AAB pairs. Replace the four inputs in the kit, verify their origin and regenerate SHA256SUMS for phone.apk watch.apk installer-base.zip phone.aab watch.aab. Checksums inside a ZIP only detect accidental changes. Trust the source before running any code with a keystore.
