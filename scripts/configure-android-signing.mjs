import fs from "node:fs";
import path from "node:path";

const required = ["ANDROID_KEYSTORE_BASE64", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_ALIAS", "ANDROID_KEY_PASSWORD"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error("Missing GitHub Actions secrets: " + missing.join(", "));
  process.exit(1);
}

const appDir = path.resolve("android/app");
const gradleFile = path.join(appDir, "build.gradle");
const keystoreFile = path.join(appDir, "coupfie-release.jks");
if (!fs.existsSync(gradleFile)) throw new Error("android/app/build.gradle not found");
const keyBytes = Buffer.from(process.env.ANDROID_KEYSTORE_BASE64.replace(/\s/g, ""), "base64");
if (!keyBytes.length) throw new Error("ANDROID_KEYSTORE_BASE64 is empty or invalid");
fs.writeFileSync(keystoreFile, keyBytes, { mode: 0o600 });

let gradle = fs.readFileSync(gradleFile, "utf8");
if (gradle.includes("coupfieReleaseSigning")) {
  console.log("Coupfie release signing is already configured.");
  process.exit(0);
}
const signing = \`
    signingConfigs {
        coupfieReleaseSigning {
            storeFile file("coupfie-release.jks")
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
\`;
if (!/android\s*\{/.test(gradle)) throw new Error("Could not find Android Gradle configuration");
gradle = gradle.replace(/android\s*\{/, (match) => match + signing);
const releaseBlock = /release\s*\{/;
if (!releaseBlock.test(gradle)) throw new Error("Could not find release buildType");
gradle = gradle.replace(releaseBlock, (match) => match + "\n            signingConfig signingConfigs.coupfieReleaseSigning");
fs.writeFileSync(gradleFile, gradle);
console.log("Configured signed Coupfie release build.");
