package app.levelup.ecosystem.biometric;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.Executor;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Native Android BiometricPrompt + Android Keystore AES-256-GCM plugin for
 * instant, hardware-protected Secret Chamber & Urge Control unlocking.
 *
 * - Prefers BIOMETRIC_STRONG with a per-unlock Keystore CryptoObject (Android's
 *   hardware-backed biometric gate).
 * - Falls back cleanly to BIOMETRIC_STRONG | BIOMETRIC_WEAK | DEVICE_CREDENTIAL
 *   when a device only exposes Class 2 biometrics or screen-lock credentials.
 * - Never stores the vault PIN in plaintext.
 */
@CapacitorPlugin(name = "LevelUpBiometric")
public class LevelUpBiometricPlugin extends Plugin {
    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS_STRONG = "levelup_sc_bio_strong_v1";
    private static final String KEY_ALIAS_FALLBACK = "levelup_sc_bio_fallback_v1";

    private static final String PREFS_NAME = "levelup_biometric_vault_v1";
    private static final String KEY_MODE = "mode";
    private static final String KEY_IV = "iv";
    private static final String KEY_CIPHERTEXT = "ciphertext";
    private static final String KEY_ENABLED_AT = "enabledAt";

    private static final String MODE_STRONG = "strong_crypto";
    private static final String MODE_FALLBACK = "biometric_keystore";

    private static final int AUTH_STRONG = BiometricManager.Authenticators.BIOMETRIC_STRONG;

    private static int getFallbackAuthenticators() {
        // On Android 10 and earlier, BiometricPrompt does not allow combining BIOMETRIC_STRONG with DEVICE_CREDENTIAL
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return BiometricManager.Authenticators.BIOMETRIC_STRONG
                    | BiometricManager.Authenticators.BIOMETRIC_WEAK
                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        }
        return BiometricManager.Authenticators.BIOMETRIC_WEAK
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    }

    private SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private boolean hasStoredBlob(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        String ct = sp.getString(KEY_CIPHERTEXT, "");
        String iv = sp.getString(KEY_IV, "");
        return ct != null && !ct.isEmpty() && iv != null && !iv.isEmpty();
    }

    private void clearStoredInternal(Context ctx) {
        prefs(ctx).edit().clear().apply();
        deleteKeyAlias(KEY_ALIAS_STRONG);
        deleteKeyAlias(KEY_ALIAS_FALLBACK);
    }

    private void deleteKeyAlias(String alias) {
        try {
            KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
            ks.load(null);
            if (ks.containsAlias(alias)) {
                ks.deleteEntry(alias);
            }
        } catch (Exception ignored) {
            // Best-effort cleanup
        }
    }

    private SecretKey loadKey(String alias) throws Exception {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        return (SecretKey) ks.getKey(alias, null);
    }

    private SecretKey generateStrongKey() throws Exception {
        deleteKeyAlias(KEY_ALIAS_STRONG);
        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        KeyGenParameterSpec.Builder builder = new KeyGenParameterSpec.Builder(
                KEY_ALIAS_STRONG,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true)
                .setInvalidatedByBiometricEnrollment(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        } else {
            // API 24-29: -1 requires biometric authentication for every single crypto operation
            builder.setUserAuthenticationValidityDurationSeconds(-1);
        }

        keyGen.init(builder.build());
        return keyGen.generateKey();
    }

    private SecretKey getOrCreateFallbackKey() throws Exception {
        SecretKey existing = loadKey(KEY_ALIAS_FALLBACK);
        if (existing != null) return existing;

        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS_FALLBACK,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
        keyGen.init(spec);
        return keyGen.generateKey();
    }

    private Cipher createGcmCipher() throws Exception {
        return Cipher.getInstance(
                KeyProperties.KEY_ALGORITHM_AES + "/"
                        + KeyProperties.BLOCK_MODE_GCM + "/"
                        + KeyProperties.ENCRYPTION_PADDING_NONE
        );
    }

    @PluginMethod
    public void checkSupport(PluginCall call) {
        Context ctx = getContext();
        BiometricManager bm = BiometricManager.from(ctx);
        int strongStatus = bm.canAuthenticate(AUTH_STRONG);
        int fallbackStatus = bm.canAuthenticate(getFallbackAuthenticators());

        JSObject out = new JSObject();
        if (strongStatus == BiometricManager.BIOMETRIC_SUCCESS) {
            out.put("supported", true);
            out.put("enrolled", true);
            out.put("strength", "strong");
        } else if (fallbackStatus == BiometricManager.BIOMETRIC_SUCCESS) {
            out.put("supported", true);
            out.put("enrolled", true);
            out.put("strength", "weak_or_credential");
        } else if (strongStatus == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
                || fallbackStatus == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
            out.put("supported", false);
            out.put("enrolled", false);
            out.put("strength", "none");
            out.put("reason", "No fingerprint or screen lock is enrolled in Android Settings yet.");
        } else if (strongStatus == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE
                || fallbackStatus == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) {
            out.put("supported", false);
            out.put("enrolled", false);
            out.put("strength", "none");
            out.put("reason", "Biometric sensor is currently unavailable. Try again in a moment.");
        } else {
            out.put("supported", false);
            out.put("enrolled", false);
            out.put("strength", "none");
            out.put("reason", "This device does not support fingerprint or biometric authentication.");
        }
        call.resolve(out);
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        JSObject out = new JSObject();
        out.put("enabled", hasStoredBlob(getContext()));
        call.resolve(out);
    }

    @PluginMethod
    public void disable(PluginCall call) {
        clearStoredInternal(getContext());
        JSObject out = new JSObject();
        out.put("ok", true);
        call.resolve(out);
    }

    @PluginMethod
    public void enable(PluginCall call) {
        final String pin = call.getString("pin", "");
        final String title = call.getString("title", "Link Fingerprint");
        final String subtitle = call.getString("subtitle", "Verify to enable instant Secret Chamber unlock");

        if (pin == null || pin.length() < 4) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", "Valid vault PIN required.");
            call.resolve(out);
            return;
        }

        final FragmentActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", "Screen is not ready for fingerprint verification.");
            call.resolve(out);
            return;
        }

        final Context ctx = activity.getApplicationContext();
        final BiometricManager bm = BiometricManager.from(ctx);
        final int strongStatus = bm.canAuthenticate(AUTH_STRONG);
        final int fallbackStatus = bm.canAuthenticate(getFallbackAuthenticators());

        final boolean useStrong = (strongStatus == BiometricManager.BIOMETRIC_SUCCESS);
        final boolean useFallback = !useStrong && (fallbackStatus == BiometricManager.BIOMETRIC_SUCCESS);

        if (!useStrong && !useFallback) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error",
                    strongStatus == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
                            ? "Add a fingerprint or screen lock in Android Settings first."
                            : "Biometric authentication is not available on this device.");
            call.resolve(out);
            return;
        }

        getBridge().executeOnMainThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(activity);
            if (useStrong) {
                try {
                    SecretKey secretKey = generateStrongKey();
                    Cipher cipher = createGcmCipher();
                    cipher.init(Cipher.ENCRYPT_MODE, secretKey);

                    BiometricPrompt prompt = new BiometricPrompt(activity, executor,
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                    JSObject out = new JSObject();
                                    try {
                                        Cipher authedCipher = result.getCryptoObject() != null
                                                ? result.getCryptoObject().getCipher()
                                                : null;
                                        if (authedCipher == null) {
                                            out.put("ok", false);
                                            out.put("error", "Hardware cipher unavailable.");
                                            call.resolve(out);
                                            return;
                                        }
                                        byte[] iv = authedCipher.getIV();
                                        byte[] encrypted = authedCipher.doFinal(pin.getBytes(StandardCharsets.UTF_8));
                                        prefs(ctx).edit()
                                                .putString(KEY_MODE, MODE_STRONG)
                                                .putString(KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                                                .putString(KEY_CIPHERTEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP))
                                                .putLong(KEY_ENABLED_AT, System.currentTimeMillis())
                                                .apply();
                                        deleteKeyAlias(KEY_ALIAS_FALLBACK);
                                        out.put("ok", true);
                                    } catch (Exception ex) {
                                        out.put("ok", false);
                                        out.put("error", "Could not save hardware fingerprint key.");
                                    }
                                    call.resolve(out);
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                    JSObject out = new JSObject();
                                    out.put("ok", false);
                                    out.put("canceled",
                                            errorCode == BiometricPrompt.ERROR_USER_CANCELED
                                                    || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                                    || errorCode == BiometricPrompt.ERROR_CANCELED);
                                    out.put("error", errString.toString());
                                    call.resolve(out);
                                }
                            });

                    BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                            .setTitle(title)
                            .setSubtitle(subtitle)
                            .setAllowedAuthenticators(AUTH_STRONG)
                            .setNegativeButtonText("Cancel")
                            .setConfirmationRequired(false)
                            .build();

                    prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
                } catch (Exception ex) {
                    // Graceful fallback to non-CryptoObject biometric gate if Keystore strong key fails on an OEM ROM
                    runFallbackEnable(activity, ctx, executor, pin, title, subtitle, call);
                }
            } else {
                runFallbackEnable(activity, ctx, executor, pin, title, subtitle, call);
            }
        });
    }

    private void runFallbackEnable(
            FragmentActivity activity,
            Context ctx,
            Executor executor,
            String pin,
            String title,
            String subtitle,
            PluginCall call
    ) {
        BiometricPrompt prompt = new BiometricPrompt(activity, executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        JSObject out = new JSObject();
                        try {
                            SecretKey key = getOrCreateFallbackKey();
                            Cipher cipher = createGcmCipher();
                            cipher.init(Cipher.ENCRYPT_MODE, key);
                            byte[] iv = cipher.getIV();
                            byte[] encrypted = cipher.doFinal(pin.getBytes(StandardCharsets.UTF_8));
                            prefs(ctx).edit()
                                    .putString(KEY_MODE, MODE_FALLBACK)
                                    .putString(KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                                    .putString(KEY_CIPHERTEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP))
                                    .putLong(KEY_ENABLED_AT, System.currentTimeMillis())
                                    .apply();
                            deleteKeyAlias(KEY_ALIAS_STRONG);
                            out.put("ok", true);
                        } catch (Exception ex) {
                            out.put("ok", false);
                            out.put("error", "Could not save biometric unlock key.");
                        }
                        call.resolve(out);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                        JSObject out = new JSObject();
                        out.put("ok", false);
                        out.put("canceled",
                                errorCode == BiometricPrompt.ERROR_USER_CANCELED
                                        || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                        || errorCode == BiometricPrompt.ERROR_CANCELED);
                        out.put("error", errString.toString());
                        call.resolve(out);
                    }
                });

        try {
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)
                    .setAllowedAuthenticators(getFallbackAuthenticators())
                    .setConfirmationRequired(false)
                    .build();

            prompt.authenticate(info);
        } catch (Exception ex) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", "Biometric prompt unavailable on this device.");
            call.resolve(out);
        }
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        final String title = call.getString("title", "Unlock Secret Chamber");
        final String subtitle = call.getString("subtitle", "Touch fingerprint sensor to enter");
        final FragmentActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", "Screen is not ready for fingerprint unlock.");
            call.resolve(out);
            return;
        }

        final Context ctx = activity.getApplicationContext();
        if (!hasStoredBlob(ctx)) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", "Fingerprint unlock is not enabled on this device yet.");
            call.resolve(out);
            return;
        }

        final SharedPreferences sp = prefs(ctx);
        final String mode = sp.getString(KEY_MODE, MODE_FALLBACK);
        final String ivB64 = sp.getString(KEY_IV, "");
        final String ctB64 = sp.getString(KEY_CIPHERTEXT, "");
        final byte[] iv;
        final byte[] ct;
        try {
            iv = Base64.decode(ivB64, Base64.NO_WRAP);
            ct = Base64.decode(ctB64, Base64.NO_WRAP);
        } catch (Exception ex) {
            clearStoredInternal(ctx);
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("invalidated", true);
            out.put("error", "Stored fingerprint data was corrupted. Unlock with PIN to re-link.");
            call.resolve(out);
            return;
        }

        getBridge().executeOnMainThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(activity);
            if (MODE_STRONG.equals(mode)) {
                try {
                    SecretKey secretKey = loadKey(KEY_ALIAS_STRONG);
                    if (secretKey == null) {
                        clearStoredInternal(ctx);
                        JSObject out = new JSObject();
                        out.put("ok", false);
                        out.put("invalidated", true);
                        out.put("error", "Fingerprint key was reset. Unlock once with your PIN and re-link.");
                        call.resolve(out);
                        return;
                    }
                    Cipher cipher = createGcmCipher();
                    cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(128, iv));

                    BiometricPrompt prompt = new BiometricPrompt(activity, executor,
                            new BiometricPrompt.AuthenticationCallback() {
                                @Override
                                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                    JSObject out = new JSObject();
                                    try {
                                        Cipher authedCipher = result.getCryptoObject() != null
                                                ? result.getCryptoObject().getCipher()
                                                : null;
                                        if (authedCipher == null) {
                                            out.put("ok", false);
                                            out.put("error", "Hardware cipher unavailable.");
                                            call.resolve(out);
                                            return;
                                        }
                                        byte[] plain = authedCipher.doFinal(ct);
                                        out.put("ok", true);
                                        out.put("pin", new String(plain, StandardCharsets.UTF_8));
                                    } catch (Exception ex) {
                                        out.put("ok", false);
                                        out.put("error", "Could not decrypt vault key. Unlock with PIN.");
                                    }
                                    call.resolve(out);
                                }

                                @Override
                                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                    JSObject out = new JSObject();
                                    out.put("ok", false);
                                    out.put("canceled",
                                            errorCode == BiometricPrompt.ERROR_USER_CANCELED
                                                    || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                                    || errorCode == BiometricPrompt.ERROR_CANCELED);
                                    out.put("error", errString.toString());
                                    call.resolve(out);
                                }
                            });

                    BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                            .setTitle(title)
                            .setSubtitle(subtitle)
                            .setAllowedAuthenticators(AUTH_STRONG)
                            .setNegativeButtonText("Use PIN")
                            .setConfirmationRequired(false)
                            .build();

                    prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
                } catch (KeyPermanentlyInvalidatedException ex) {
                    clearStoredInternal(ctx);
                    JSObject out = new JSObject();
                    out.put("ok", false);
                    out.put("invalidated", true);
                    out.put("error", "Device fingerprints changed. Unlock once with your PIN to re-link.");
                    call.resolve(out);
                } catch (Exception ex) {
                    JSObject out = new JSObject();
                    out.put("ok", false);
                    out.put("error", "Fingerprint verification unavailable. Use your PIN.");
                    call.resolve(out);
                }
            } else {
                BiometricPrompt prompt = new BiometricPrompt(activity, executor,
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                JSObject out = new JSObject();
                                try {
                                    SecretKey key = loadKey(KEY_ALIAS_FALLBACK);
                                    if (key == null) {
                                        clearStoredInternal(ctx);
                                        out.put("ok", false);
                                        out.put("invalidated", true);
                                        out.put("error", "Biometric key missing. Unlock once with your PIN to re-link.");
                                        call.resolve(out);
                                        return;
                                    }
                                    Cipher cipher = createGcmCipher();
                                    cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
                                    byte[] plain = cipher.doFinal(ct);
                                    out.put("ok", true);
                                    out.put("pin", new String(plain, StandardCharsets.UTF_8));
                                } catch (Exception ex) {
                                    out.put("ok", false);
                                    out.put("error", "Could not decrypt vault key. Unlock with PIN.");
                                }
                                call.resolve(out);
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                JSObject out = new JSObject();
                                out.put("ok", false);
                                out.put("canceled",
                                        errorCode == BiometricPrompt.ERROR_USER_CANCELED
                                                || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                                || errorCode == BiometricPrompt.ERROR_CANCELED);
                                out.put("error", errString.toString());
                                call.resolve(out);
                            }
                        });

                try {
                    BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                            .setTitle(title)
                            .setSubtitle(subtitle)
                            .setAllowedAuthenticators(getFallbackAuthenticators())
                            .setConfirmationRequired(false)
                            .build();

                    prompt.authenticate(info);
                } catch (Exception ex) {
                    JSObject out = new JSObject();
                    out.put("ok", false);
                    out.put("error", "Biometric prompt unavailable on this device.");
                    call.resolve(out);
                }
            }
        });
    }

    @PluginMethod
    public void rewrap(PluginCall call) {
        final String pin = call.getString("pin", "");
        Context ctx = getContext();
        if (!hasStoredBlob(ctx)) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("needsReenroll", false);
            call.resolve(out);
            return;
        }
        String mode = prefs(ctx).getString(KEY_MODE, MODE_FALLBACK);
        if (MODE_STRONG.equals(mode)) {
            // Hardware-gated strong keys require fresh biometric confirmation to encrypt a new PIN
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("needsReenroll", true);
            call.resolve(out);
            return;
        }
        try {
            SecretKey key = getOrCreateFallbackKey();
            Cipher cipher = createGcmCipher();
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            byte[] encrypted = cipher.doFinal(pin.getBytes(StandardCharsets.UTF_8));
            prefs(ctx).edit()
                    .putString(KEY_MODE, MODE_FALLBACK)
                    .putString(KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                    .putString(KEY_CIPHERTEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP))
                    .putLong(KEY_ENABLED_AT, System.currentTimeMillis())
                    .apply();
            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("needsReenroll", false);
            call.resolve(out);
        } catch (Exception ex) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("needsReenroll", true);
            call.resolve(out);
        }
    }
}
