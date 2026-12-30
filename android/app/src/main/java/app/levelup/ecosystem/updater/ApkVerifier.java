package app.levelup.ecosystem.updater;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Cryptographic and package-identity verification for downloaded APKs before launching Android's installer.
 * Rejects truncated, corrupted, non-APK, spoofed-package, downgrade, or mismatched-signing-key files.
 */
public final class ApkVerifier {
    public static final class VerificationResult {
        public final boolean valid;
        public final String errorMessage;
        public final String archivePackageName;
        public final long archiveVersionCode;
        public final String archiveVersionName;
        public final String computedSha256;

        private VerificationResult(
                boolean valid,
                String errorMessage,
                String archivePackageName,
                long archiveVersionCode,
                String archiveVersionName,
                String computedSha256
        ) {
            this.valid = valid;
            this.errorMessage = errorMessage;
            this.archivePackageName = archivePackageName;
            this.archiveVersionCode = archiveVersionCode;
            this.archiveVersionName = archiveVersionName;
            this.computedSha256 = computedSha256;
        }

        static VerificationResult ok(String pkg, long code, String name, String sha256) {
            return new VerificationResult(true, "", pkg, code, name, sha256);
        }

        static VerificationResult fail(String reason) {
            return new VerificationResult(false, reason, "", 0L, "", "");
        }
    }

    private ApkVerifier() {}

    public static VerificationResult verify(
            Context context,
            File apkFile,
            String expectedSha256,
            long expectedSizeBytes,
            String expectedPackageName
    ) {
        if (apkFile == null || !apkFile.exists() || !apkFile.isFile()) {
            return VerificationResult.fail("Downloaded APK file is missing.");
        }
        long actualSize = apkFile.length();
        if (actualSize <= 1024L || actualSize > UpdateConstants.MAX_APK_BYTES) {
            return VerificationResult.fail("Downloaded APK size is invalid or incomplete.");
        }
        if (expectedSizeBytes > 0L && actualSize != expectedSizeBytes) {
            return VerificationResult.fail("Downloaded APK size mismatch (" + actualSize + " vs " + expectedSizeBytes + " bytes).");
        }
        if (!hasZipMagicBytes(apkFile)) {
            return VerificationResult.fail("Downloaded file is corrupted or not a valid APK archive.");
        }

        String computedSha256;
        try {
            computedSha256 = computeFileSha256(apkFile);
        } catch (Exception e) {
            return VerificationResult.fail("Failed to compute APK checksum.");
        }

        if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
            String cleanExpected = expectedSha256.trim().toLowerCase(Locale.US);
            if (!computedSha256.equals(cleanExpected)) {
                return VerificationResult.fail("APK integrity checksum mismatch. The download may be corrupted or untrusted.");
            }
        }

        PackageManager pm = context.getPackageManager();
        String installedPkg = context.getPackageName();
        String requiredPkg = (expectedPackageName != null && !expectedPackageName.trim().isEmpty())
                ? expectedPackageName.trim()
                : installedPkg;

        PackageInfo installedInfo;
        PackageInfo archiveInfo;
        try {
            installedInfo = getPackageInfoWithSigners(pm, installedPkg);
            archiveInfo = getArchiveInfoWithSigners(pm, apkFile.getAbsolutePath());
        } catch (Exception e) {
            return VerificationResult.fail("Unable to inspect APK package information.");
        }

        if (archiveInfo == null || archiveInfo.packageName == null) {
            return VerificationResult.fail("APK archive is damaged or unreadable by Android.");
        }
        if (!installedPkg.equals(archiveInfo.packageName) || !requiredPkg.equals(archiveInfo.packageName)) {
            return VerificationResult.fail("APK package ID mismatch (" + archiveInfo.packageName + "). Update rejected for safety.");
        }

        long installedCode = getVersionCodeCompat(installedInfo);
        long archiveCode = getVersionCodeCompat(archiveInfo);
        if (archiveCode <= installedCode) {
            return VerificationResult.fail("Downloaded APK version (" + archiveCode + ") is not newer than installed version (" + installedCode + ").");
        }

        Set<String> installedCerts = extractCertFingerprints(installedInfo);
        Set<String> archiveCerts = extractCertFingerprints(archiveInfo);
        if (installedCerts.isEmpty() || archiveCerts.isEmpty()) {
            return VerificationResult.fail("Could not verify APK signing certificate.");
        }

        boolean certMatches = false;
        for (String cert : archiveCerts) {
            if (installedCerts.contains(cert)) {
                certMatches = true;
                break;
            }
        }
        if (!certMatches) {
            String installedShort = firstShortFingerprint(installedCerts);
            String archiveShort = firstShortFingerprint(archiveCerts);
            String detail = (!installedShort.isEmpty() && !archiveShort.isEmpty())
                    ? " (installed " + installedShort + "… vs new APK " + archiveShort + "…)"
                    : "";
            return VerificationResult.fail(
                    "Signing certificate mismatch" + detail
                            + ". Android cannot update across different keys. Save one permanent keystore in GitHub Secrets, back up your data, then reinstall once."
            );
        }

        String vName = archiveInfo.versionName != null ? archiveInfo.versionName : "";
        return VerificationResult.ok(archiveInfo.packageName, archiveCode, vName, computedSha256);
    }

    public static long getInstalledVersionCode(Context context) {
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            return getVersionCodeCompat(info);
        } catch (Exception e) {
            return 0L;
        }
    }

    public static String getInstalledVersionName(Context context) {
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            return info.versionName != null ? info.versionName : "1.0.0";
        } catch (Exception e) {
            return "1.0.0";
        }
    }

    public static String getInstalledSigningCertShort(Context context) {
        try {
            PackageInfo info = getPackageInfoWithSigners(context.getPackageManager(), context.getPackageName());
            return firstShortFingerprint(extractCertFingerprints(info));
        } catch (Exception e) {
            return "";
        }
    }

    private static String firstShortFingerprint(Set<String> certs) {
        if (certs == null) return "";
        for (String c : certs) {
            if (c != null && !c.isEmpty()) {
                return c.length() > 16 ? c.substring(0, 16) : c;
            }
        }
        return "";
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getPackageInfoWithSigners(PackageManager pm, String packageName)
            throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pm.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES);
        }
        return pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES);
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getArchiveInfoWithSigners(PackageManager pm, String path) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pm.getPackageArchiveInfo(path, PackageManager.GET_SIGNING_CERTIFICATES);
        }
        return pm.getPackageArchiveInfo(path, PackageManager.GET_SIGNATURES);
    }

    @SuppressWarnings("deprecation")
    private static long getVersionCodeCompat(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return info.getLongVersionCode();
        }
        return info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static Set<String> extractCertFingerprints(PackageInfo info) {
        Set<String> result = new HashSet<>();
        if (info == null) return result;
        try {
            Signature[] signatures = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                SigningInfo signingInfo = info.signingInfo;
                if (signingInfo != null) {
                    signatures = signingInfo.hasMultipleSigners()
                            ? signingInfo.getApkContentsSigners()
                            : signingInfo.getSigningCertificateHistory();
                }
            } else {
                signatures = info.signatures;
            }
            if (signatures != null) {
                for (Signature sig : signatures) {
                    if (sig != null) {
                        result.add(sha256Hex(sig.toByteArray()));
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    private static boolean hasZipMagicBytes(File file) {
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] header = new byte[4];
            int read = fis.read(header);
            return read == 4
                    && header[0] == 0x50 // P
                    && header[1] == 0x4B // K
                    && header[2] == 0x03
                    && header[3] == 0x04;
        } catch (Exception e) {
            return false;
        }
    }

    public static String computeFileSha256(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[16 * 1024];
        try (FileInputStream fis = new FileInputStream(file)) {
            int n;
            while ((n = fis.read(buf)) > 0) {
                md.update(buf, 0, n);
            }
        }
        return bytesToHex(md.digest());
    }

    private static String sha256Hex(byte[] input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return bytesToHex(md.digest(input));
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }
}
