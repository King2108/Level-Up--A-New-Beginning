package app.levelup.ecosystem.media;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

/**
 * Native Capacitor 8 plugin for reliably saving Activity Cards into the Android
 * device Gallery via MediaStore (Pictures/LEVEL UP) and sharing generated cards
 * through FileProvider + Intent.ACTION_SEND.
 *
 * - Android 10+ (API 29+): Uses scoped MediaStore RELATIVE_PATH + IS_PENDING.
 *   Requires zero broad storage permissions.
 * - Android 7-9 (API 24-28): Uses WRITE_EXTERNAL_STORAGE (maxSdkVersion=28)
 *   and MediaScannerConnection.scanFile so saved images appear in Gallery.
 */
@CapacitorPlugin(
        name = "LevelUpMedia",
        permissions = {
                @Permission(
                        alias = "legacyStorage",
                        strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }
                )
        }
)
public class LevelUpMediaPlugin extends Plugin {
    private static final String DEFAULT_ALBUM = "LEVEL UP";
    private static final int MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
    private static final long TEMP_SHARE_MAX_AGE_MS = 24L * 60L * 60L * 1000L;

    @PluginMethod
    public void setSecureScreen(PluginCall call) {
        final boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getBridge().executeOnMainThread(() -> {
            try {
                if (getActivity() != null && getActivity().getWindow() != null) {
                    if (enabled) {
                        getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    } else {
                        getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    }
                }
                JSObject res = new JSObject();
                res.put("enabled", enabled);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Could not update screen security mode.");
            }
        });
    }

    @PluginMethod
    public void saveImageToGallery(PluginCall call) {
        String rawBase64 = call.getString("base64Data", "");
        if (rawBase64 == null || rawBase64.trim().isEmpty()) {
            call.reject("Image data is empty. Please regenerate the card and try again.");
            return;
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            if (getPermissionState("legacyStorage") != PermissionState.GRANTED
                    && getContext().checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    != PackageManager.PERMISSION_GRANTED) {
                requestPermissionForAlias("legacyStorage", call, "legacyStoragePermissionCallback");
                return;
            }
        }

        performGallerySave(call);
    }

    @PermissionCallback
    private void legacyStoragePermissionCallback(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                && getContext().checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
            call.reject("Storage permission is required on Android 9 and earlier to save images to your Gallery.");
            return;
        }
        performGallerySave(call);
    }

    private void performGallerySave(PluginCall call) {
        final String rawBase64 = call.getString("base64Data", "");
        final String requestedMime = call.getString("mimeType", "image/png");
        final String requestedName = call.getString("fileName", "LEVEL-UP-card.png");
        final String requestedAlbum = call.getString("albumName", DEFAULT_ALBUM);

        final String mimeType = normalizeMimeType(requestedMime);
        if (mimeType == null) {
            call.reject("Unsupported image format. Please export as PNG or JPEG.");
            return;
        }
        final String extension = "image/jpeg".equals(mimeType) ? ".jpg" : ".png";
        final String safeAlbum = sanitizeAlbumName(requestedAlbum);
        final String baseFileName = sanitizeBaseFileName(requestedName, extension);

        getBridge().execute(() -> {
            byte[] imageBytes;
            try {
                imageBytes = decodeImageBytes(rawBase64, mimeType);
            } catch (IllegalArgumentException ex) {
                call.reject(ex.getMessage());
                return;
            }

            Context ctx = getContext();
            try {
                JSObject result;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    result = saveViaMediaStoreApi29(ctx, imageBytes, baseFileName, extension, mimeType, safeAlbum);
                } else {
                    result = saveViaLegacyPictures(ctx, imageBytes, baseFileName, extension, mimeType, safeAlbum);
                }
                call.resolve(result);
            } catch (Exception ex) {
                String msg = ex.getMessage();
                call.reject(msg != null && !msg.trim().isEmpty()
                        ? "Could not save image to Gallery: " + msg
                        : "Could not save image to Gallery. Please check available storage and try again.");
            }
        });
    }

    @PluginMethod
    public void shareImage(PluginCall call) {
        final String rawBase64 = call.getString("base64Data", "");
        final String requestedMime = call.getString("mimeType", "image/png");
        final String requestedName = call.getString("fileName", "LEVEL-UP-card.png");
        final String title = call.getString("title", "LEVEL UP Activity Card");
        final String text = call.getString("text", "");

        if (rawBase64 == null || rawBase64.trim().isEmpty()) {
            call.reject("Image data is empty. Please try again.");
            return;
        }

        final String mimeType = normalizeMimeType(requestedMime);
        if (mimeType == null) {
            call.reject("Unsupported image format for sharing.");
            return;
        }
        final String extension = "image/jpeg".equals(mimeType) ? ".jpg" : ".png";
        final String safeFileName = sanitizeBaseFileName(requestedName, extension) + extension;

        getBridge().execute(() -> {
            byte[] imageBytes;
            try {
                imageBytes = decodeImageBytes(rawBase64, mimeType);
            } catch (IllegalArgumentException ex) {
                call.reject(ex.getMessage());
                return;
            }

            Context ctx = getContext();
            File shareDir = new File(ctx.getCacheDir(), "shared_cards");
            if (!shareDir.exists() && !shareDir.mkdirs()) {
                call.reject("Could not prepare temporary share folder.");
                return;
            }

            cleanupOldSharedFiles(shareDir);

            File outFile = new File(shareDir, safeFileName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(imageBytes);
                fos.flush();
            } catch (IOException ex) {
                call.reject("Could not write temporary card image for sharing.");
                return;
            }

            final Uri contentUri;
            try {
                contentUri = FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        outFile
                );
            } catch (IllegalArgumentException ex) {
                call.reject("File sharing provider is unavailable on this device.");
                return;
            }

            getBridge().executeOnMainThread(() -> {
                try {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType(mimeType);
                    sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                    if (title != null && !title.isEmpty()) {
                        sendIntent.putExtra(Intent.EXTRA_TITLE, title);
                    }
                    if (text != null && !text.isEmpty()) {
                        sendIntent.putExtra(Intent.EXTRA_TEXT, text);
                    }
                    sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                    if (getActivity() == null) {
                        call.reject("App window is unavailable for sharing right now. Please try again.");
                        return;
                    }
                    Intent chooser = Intent.createChooser(sendIntent, title);
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getActivity().startActivity(chooser);

                    JSObject res = new JSObject();
                    res.put("shared", true);
                    res.put("fileName", safeFileName);
                    call.resolve(res);
                } catch (Exception ex) {
                    call.reject("Could not open Android share sheet.");
                }
            });
        });
    }

    private JSObject saveViaMediaStoreApi29(
            Context ctx,
            byte[] imageBytes,
            String baseFileName,
            String extension,
            String mimeType,
            String albumName
    ) throws IOException {
        ContentResolver resolver = ctx.getContentResolver();
        String relativePath = Environment.DIRECTORY_PICTURES + "/" + albumName + "/";
        Uri collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String uniqueDisplayName = resolveUniqueMediaStoreName(resolver, collection, relativePath, baseFileName, extension);

        long nowSec = System.currentTimeMillis() / 1000L;
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, uniqueDisplayName);
        values.put(MediaStore.Images.Media.MIME_TYPE, mimeType);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, relativePath);
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        values.put(MediaStore.Images.Media.DATE_ADDED, nowSec);
        values.put(MediaStore.Images.Media.DATE_MODIFIED, nowSec);

        Uri insertedUri = resolver.insert(collection, values);
        if (insertedUri == null) {
            throw new IOException("MediaStore did not allocate a gallery entry.");
        }

        boolean published = false;
        try {
            try (OutputStream out = resolver.openOutputStream(insertedUri, "w")) {
                if (out == null) {
                    throw new IOException("Unable to open gallery output stream.");
                }
                out.write(imageBytes);
                out.flush();
            }

            long writtenBytes = verifySavedDescriptorSize(resolver, insertedUri);
            if (writtenBytes > 0 && writtenBytes < imageBytes.length) {
                throw new IOException("Saved image file was incomplete (" + writtenBytes + " of " + imageBytes.length + " bytes).");
            }

            ContentValues publishValues = new ContentValues();
            publishValues.put(MediaStore.Images.Media.IS_PENDING, 0);
            publishValues.put(MediaStore.Images.Media.DATE_MODIFIED, System.currentTimeMillis() / 1000L);
            int updatedRows = resolver.update(insertedUri, publishValues, null, null);
            if (updatedRows <= 0) {
                throw new IOException("Saved file could not be finalized in MediaStore.");
            }
            published = true;
        } finally {
            if (!published) {
                try {
                    resolver.delete(insertedUri, null, null);
                } catch (Exception ignored) {
                    // Best-effort cleanup so interrupted saves never leave stuck pending entries
                }
            }
        }

        String actualDisplayName = uniqueDisplayName;
        String actualRelativePath = relativePath;
        long actualSizeBytes = imageBytes.length;

        String[] verifyProjection = new String[] {
                MediaStore.Images.Media.DISPLAY_NAME,
                MediaStore.Images.Media.RELATIVE_PATH,
                MediaStore.Images.Media.SIZE
        };
        try (Cursor cursor = resolver.query(insertedUri, verifyProjection, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int nameIdx = cursor.getColumnIndex(MediaStore.Images.Media.DISPLAY_NAME);
                int pathIdx = cursor.getColumnIndex(MediaStore.Images.Media.RELATIVE_PATH);
                int sizeIdx = cursor.getColumnIndex(MediaStore.Images.Media.SIZE);
                if (nameIdx >= 0 && cursor.getString(nameIdx) != null && !cursor.getString(nameIdx).isEmpty()) {
                    actualDisplayName = cursor.getString(nameIdx);
                }
                if (pathIdx >= 0 && cursor.getString(pathIdx) != null && !cursor.getString(pathIdx).isEmpty()) {
                    actualRelativePath = cursor.getString(pathIdx);
                }
                if (sizeIdx >= 0 && cursor.getLong(sizeIdx) > 0L) {
                    actualSizeBytes = cursor.getLong(sizeIdx);
                }
            }
        } catch (Exception ignored) {
            // Fall back to known written metadata if read-back query is unavailable
        }

        String normalizedRelPath = actualRelativePath.endsWith("/") ? actualRelativePath : actualRelativePath + "/";
        JSObject result = new JSObject();
        result.put("saved", true);
        result.put("uri", insertedUri.toString());
        result.put("displayName", actualDisplayName);
        result.put("albumName", albumName);
        result.put("path", normalizedRelPath + actualDisplayName);
        result.put("sizeBytes", actualSizeBytes);
        return result;
    }

    private long verifySavedDescriptorSize(ContentResolver resolver, Uri uri) {
        try (ParcelFileDescriptor pfd = resolver.openFileDescriptor(uri, "r")) {
            if (pfd == null) return -1L;
            return pfd.getStatSize();
        } catch (Exception ignored) {
            return -1L;
        }
    }

    private JSObject saveViaLegacyPictures(
            Context ctx,
            byte[] imageBytes,
            String baseFileName,
            String extension,
            String mimeType,
            String albumName
    ) throws IOException {
        File picturesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
        File albumDir = new File(picturesDir, albumName);
        if (!albumDir.exists() && !albumDir.mkdirs()) {
            throw new IOException("Could not create Pictures/" + albumName + " folder.");
        }

        String displayName = baseFileName + extension;
        File outFile = new File(albumDir, displayName);
        int counter = 2;
        while (outFile.exists() && counter < 500) {
            displayName = baseFileName + "_" + counter + extension;
            outFile = new File(albumDir, displayName);
            counter++;
        }

        // Write to a hidden temp file first so interrupted saves never expose corrupted images to Gallery
        File tempFile = new File(albumDir, "." + displayName + ".tmp");
        boolean moved = false;
        try {
            try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                fos.write(imageBytes);
                fos.flush();
                fos.getFD().sync();
            }
            if (!tempFile.exists() || tempFile.length() != imageBytes.length) {
                throw new IOException("Saved image file was incomplete.");
            }
            if (!tempFile.renameTo(outFile)) {
                throw new IOException("Could not finalize image file in Pictures/" + albumName + ".");
            }
            moved = true;
        } finally {
            if (!moved && tempFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tempFile.delete();
            }
        }

        MediaScannerConnection.scanFile(
                ctx,
                new String[] { outFile.getAbsolutePath() },
                new String[] { mimeType },
                null
        );

        JSObject result = new JSObject();
        result.put("saved", true);
        result.put("uri", Uri.fromFile(outFile).toString());
        result.put("displayName", displayName);
        result.put("albumName", albumName);
        result.put("path", "Pictures/" + albumName + "/" + displayName);
        result.put("sizeBytes", outFile.length());
        return result;
    }

    private String resolveUniqueMediaStoreName(
            ContentResolver resolver,
            Uri collection,
            String relativePath,
            String baseFileName,
            String extension
    ) {
        String candidate = baseFileName + extension;
        int counter = 2;
        while (mediaStoreDisplayNameExists(resolver, collection, relativePath, candidate) && counter < 500) {
            candidate = baseFileName + "_" + counter + extension;
            counter++;
        }
        return candidate;
    }

    private boolean mediaStoreDisplayNameExists(
            ContentResolver resolver,
            Uri collection,
            String relativePath,
            String displayName
    ) {
        String[] projection = new String[] { MediaStore.Images.Media._ID };
        String selection = MediaStore.Images.Media.DISPLAY_NAME + "=? AND ("
                + MediaStore.Images.Media.RELATIVE_PATH + "=? OR "
                + MediaStore.Images.Media.RELATIVE_PATH + "=?)";
        String withSlash = relativePath.endsWith("/") ? relativePath : relativePath + "/";
        String withoutSlash = relativePath.endsWith("/")
                ? relativePath.substring(0, relativePath.length() - 1)
                : relativePath;
        String[] selectionArgs = new String[] { displayName, withSlash, withoutSlash };

        Cursor cursor = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bundle queryArgs = new Bundle();
                queryArgs.putString(ContentResolver.QUERY_ARG_SQL_SELECTION, selection);
                queryArgs.putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, selectionArgs);
                queryArgs.putInt(MediaStore.QUERY_ARG_MATCH_PENDING, MediaStore.MATCH_INCLUDE);
                cursor = resolver.query(collection, projection, queryArgs, null);
            } else {
                cursor = resolver.query(collection, projection, selection, selectionArgs, null);
            }
            return cursor != null && cursor.moveToFirst();
        } catch (Exception ignored) {
            return false;
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }
    }

    private byte[] decodeImageBytes(String rawBase64, String expectedMimeType) {
        String clean = rawBase64.trim();
        int commaIdx = clean.indexOf(',');
        if (clean.startsWith("data:") && commaIdx >= 0) {
            String header = clean.substring(5, commaIdx).toLowerCase(Locale.US);
            int semiIdx = header.indexOf(';');
            String embeddedMime = semiIdx >= 0 ? header.substring(0, semiIdx).trim() : header.trim();
            if ("image/jpg".equals(embeddedMime)) embeddedMime = "image/jpeg";
            if (!embeddedMime.isEmpty() && !embeddedMime.equals(expectedMimeType)) {
                throw new IllegalArgumentException("Image data format (" + embeddedMime + ") does not match requested format (" + expectedMimeType + ").");
            }
            clean = clean.substring(commaIdx + 1);
        }
        byte[] decoded;
        try {
            decoded = Base64.decode(clean, Base64.DEFAULT);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Could not decode card image data.");
        }
        if (decoded == null || decoded.length < 32) {
            throw new IllegalArgumentException("Generated card image is empty or incomplete.");
        }
        if (decoded.length > MAX_IMAGE_BYTES) {
            throw new IllegalArgumentException("Generated image exceeds maximum allowed size.");
        }
        if (!hasValidImageSignature(decoded, expectedMimeType)) {
            throw new IllegalArgumentException("Generated image bytes are invalid or corrupted for " + expectedMimeType + ".");
        }
        return decoded;
    }

    private boolean hasValidImageSignature(byte[] bytes, String mimeType) {
        if ("image/png".equals(mimeType)) {
            // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
            return bytes.length >= 8
                    && (bytes[0] & 0xFF) == 0x89
                    && (bytes[1] & 0xFF) == 0x50
                    && (bytes[2] & 0xFF) == 0x4E
                    && (bytes[3] & 0xFF) == 0x47
                    && (bytes[4] & 0xFF) == 0x0D
                    && (bytes[5] & 0xFF) == 0x0A
                    && (bytes[6] & 0xFF) == 0x1A
                    && (bytes[7] & 0xFF) == 0x0A;
        }
        if ("image/jpeg".equals(mimeType)) {
            // JPEG SOI + marker prefix: FF D8 FF
            return bytes.length >= 3
                    && (bytes[0] & 0xFF) == 0xFF
                    && (bytes[1] & 0xFF) == 0xD8
                    && (bytes[2] & 0xFF) == 0xFF;
        }
        return false;
    }

    private String normalizeMimeType(String rawMime) {
        if (rawMime == null) return "image/png";
        String lower = rawMime.trim().toLowerCase(Locale.US);
        if ("image/png".equals(lower)) return "image/png";
        if ("image/jpeg".equals(lower) || "image/jpg".equals(lower)) return "image/jpeg";
        return null;
    }

    private String sanitizeAlbumName(String raw) {
        if (raw == null || raw.trim().isEmpty()) return DEFAULT_ALBUM;
        String cleaned = raw.trim().replaceAll("[^a-zA-Z0-9 _-]", "").replaceAll("\\s+", " ");
        return cleaned.isEmpty() ? DEFAULT_ALBUM : cleaned.substring(0, Math.min(cleaned.length(), 40));
    }

    private String sanitizeBaseFileName(String raw, String extension) {
        String fallback = "LEVEL-UP-card-" + System.currentTimeMillis();
        if (raw == null || raw.trim().isEmpty()) return fallback;
        String name = raw.trim();
        String lower = name.toLowerCase(Locale.US);
        if (lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            name = name.substring(0, name.lastIndexOf('.'));
        }
        name = name.replaceAll("[^a-zA-Z0-9_-]", "-").replaceAll("-{2,}", "-");
        name = name.replaceAll("^-+|-+$", "");
        if (name.isEmpty()) return fallback;
        return name.substring(0, Math.min(name.length(), 72));
    }

    private void cleanupOldSharedFiles(File shareDir) {
        File[] files = shareDir.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - TEMP_SHARE_MAX_AGE_MS;
        for (File file : files) {
            if (file.isFile() && file.lastModified() < cutoff) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }
}
