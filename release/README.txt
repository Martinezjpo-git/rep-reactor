Rep Reactor 1.7 local signing
For Play Store uploads read PLAY.md and run Play-Windows.cmd or java Sign.java play with a separate RSA upload key. The steps below are for direct installation.

Extract the entire ZIP. This contains unsigned production builds. Only install APKs from the signed output folder. Keep your release keystore and passwords private.

Windows: double-click Sign-Windows.cmd.
macOS or Linux: in a terminal in this folder run java Sign.java
On macOS with Android Studio you can also run
"/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/java" Sign.java

Use JDK 17 or 21 and Android SDK Build Tools 35.0.0. If prompted, give the SDK directory displayed in Android Studio's SDK Manager. Use the original .jks or .p12 and its password locally. The tool runs offline. It verifies the input hashes, checks the keystore certificate, signs the phone and watch, rebuilds the installer and verifies all three signatures and the embedded watch bytes.

The archived production app uses com.repreactor.app with the following public fingerprints.
SHA-256  ccc684cb6f9859a93ba00f5893fb429ab0410e4a0543b89d44c188ed99aa7e49
SHA-1    0B:EE:D0:14:0D:D6:83:2C:5F:FF:91:D4:2B:A0:26:4E:7E:A1:98:2F

For an update, stop at a key mismatch. A new key is only for a fresh installation. Export a backup first. Preview stores its own history under com.repreactor.preview. Use backup and restore to transfer that history. The old test-signed installer helper may need to be uninstalled separately because its package ID is unchanged.

Install the signed phone and installer APKs on the phone. Use the installer to pair and install the watch runtime. The signed watch APK alone is also supplied for watch-only sideloading.

Google Drive: enable the Drive API, configure OAuth consent and create an Android OAuth client in Google Cloud for the package and public SHA-1 from certificate.txt. Add your account to test users if applicable. If Play App Signing is used, register the Play app signing certificate for Play-distributed installs. Never upload your keystore to set up OAuth.
