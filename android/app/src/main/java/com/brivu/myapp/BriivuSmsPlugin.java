package com.brivu.myapp;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.app.role.RoleManager;
import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.provider.Telephony;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.telephony.SmsManager;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;
import android.util.Log;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Local-only SMS Capacitor Plugin shared by MainActivity (Bulk SMS) and BriivuSmsActivity (Ordinary SMS Inbox).
 * STRICT PRIVACY: All contacts, recipients, templates, campaigns, and SMS messages remain exclusively on-device.
 * Custom app SMS data is encrypted with Android Keystore AES-256-GCM inside noBackupFilesDir().
 */
@CapacitorPlugin(
    name = "BriivuSms",
    permissions = {
        @Permission(strings = { Manifest.permission.SEND_SMS }, alias = "sendSms"),
        @Permission(strings = { Manifest.permission.READ_SMS }, alias = "readSms"),
        @Permission(strings = { Manifest.permission.RECEIVE_SMS }, alias = "receiveSms"),
        @Permission(strings = { Manifest.permission.READ_CONTACTS }, alias = "readContacts")
    }
)
public class BriivuSmsPlugin extends Plugin {
    private static final String TAG = "BriivuSmsPlugin";
    private static final String KEY_ALIAS = "briivu_sms_vault_aes_key_v1";
    private static final String VAULT_FILE = "briivu_sms_vault.enc";
    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final int GCM_IV_LEN = 12;
    private static final int GCM_TAG_BITS = 128;
    private static final byte[] VAULT_V2_MAGIC = new byte[] { 'B', 'S', 'M', 'S', 'V', '2', 0, 0 };
    private static final int VAULT_CHUNK_BYTES = 32 * 1024;
    private static final Object VAULT_LOCK = new Object();

    private static final CopyOnWriteArrayList<WeakReference<BriivuSmsPlugin>> ACTIVE_INSTANCES =
        new CopyOnWriteArrayList<>();

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        super.load();
        ACTIVE_INSTANCES.add(new WeakReference<>(this));
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        ACTIVE_INSTANCES.removeIf(ref -> ref.get() == null || ref.get() == this);
    }

    public static void notifySmsReceived(String sender, String body, long timestamp) {
        JSObject payload = new JSObject();
        payload.put("address", sender != null ? sender : "");
        payload.put("body", body != null ? body : "");
        payload.put("timestamp", timestamp);
        for (WeakReference<BriivuSmsPlugin> ref : ACTIVE_INSTANCES) {
            BriivuSmsPlugin inst = ref.get();
            if (inst != null) {
                try {
                    inst.notifyListeners("smsReceived", payload, true);
                } catch (Exception ignored) {
                }
            }
        }
    }

    public static void notifySmsIntentUpdated(String recipient, String body) {
        JSObject payload = new JSObject();
        payload.put("recipient", recipient != null ? recipient : "");
        payload.put("body", body != null ? body : "");
        for (WeakReference<BriivuSmsPlugin> ref : ACTIVE_INSTANCES) {
            BriivuSmsPlugin inst = ref.get();
            if (inst != null) {
                try {
                    inst.notifyListeners("smsIntentUpdated", payload, true);
                } catch (Exception ignored) {
                }
            }
        }
    }

    private boolean isGranted(String permission) {
        Context ctx = getContext();
        if (ctx == null) return false;
        return ContextCompat.checkSelfPermission(ctx, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isDefaultSmsApp() {
        Context ctx = getContext();
        if (ctx == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                RoleManager rm = ctx.getSystemService(RoleManager.class);
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_SMS)) {
                    return rm.isRoleHeld(RoleManager.ROLE_SMS);
                }
            }
            String defPkg = Telephony.Sms.getDefaultSmsPackage(ctx);
            return ctx.getPackageName().equals(defPkg);
        } catch (Exception e) {
            Log.w(TAG, "isDefaultSmsApp check note: " + e.getMessage());
            return false;
        }
    }

    private JSObject buildStatusObject() {
        JSObject perms = new JSObject();
        perms.put("sendSms", isGranted(Manifest.permission.SEND_SMS));
        perms.put("readSms", isGranted(Manifest.permission.READ_SMS));
        perms.put("receiveSms", isGranted(Manifest.permission.RECEIVE_SMS));
        perms.put("readContacts", isGranted(Manifest.permission.READ_CONTACTS));

        JSObject ret = new JSObject();
        ret.put("isAndroidNative", true);
        ret.put("permissions", perms);
        ret.put("isDefaultSms", isDefaultSmsApp());
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        return ret;
    }

    @PluginMethod
    public void getLaunchContext(PluginCall call) {
        JSObject ret = new JSObject();
        Activity act = getActivity();
        boolean isSmsStandalone = act instanceof BriivuSmsActivity;
        ret.put("isAndroidNative", true);
        ret.put("isStandaloneSmsLauncher", isSmsStandalone);
        ret.put("mode", isSmsStandalone ? "sms-inbox" : "main");
        if (isSmsStandalone) {
            BriivuSmsActivity smsAct = (BriivuSmsActivity) act;
            ret.put("initialRecipient", smsAct.getInitialRecipient());
            ret.put("initialBody", smsAct.getInitialBody());
            smsAct.clearInitialIntentData();
        } else {
            ret.put("initialRecipient", "");
            ret.put("initialBody", "");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void requestSmsPermissions(PluginCall call) {
        String[] aliases = new String[] { "sendSms", "readSms", "receiveSms", "readContacts" };
        requestPermissionForAliases(aliases, call, "smsPermissionsCallback");
    }

    @PermissionCallback
    private void smsPermissionsCallback(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void requestDefaultSmsRole(PluginCall call) {
        Context ctx = getContext();
        Activity act = getActivity();
        if (ctx == null || act == null) {
            JSObject ret = buildStatusObject();
            ret.put("requested", false);
            call.resolve(ret);
            return;
        }
        if (isDefaultSmsApp()) {
            JSObject ret = buildStatusObject();
            ret.put("requested", false);
            call.resolve(ret);
            return;
        }
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                RoleManager rm = ctx.getSystemService(RoleManager.class);
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_SMS)) {
                    intent = rm.createRequestRoleIntent(RoleManager.ROLE_SMS);
                } else {
                    intent = new Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT);
                    intent.putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, ctx.getPackageName());
                }
            } else {
                intent = new Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT);
                intent.putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, ctx.getPackageName());
            }
            startActivityForResult(call, intent, "defaultSmsRoleCallback");
        } catch (Exception e) {
            Log.w(TAG, "requestDefaultSmsRole error: " + e.getMessage());
            JSObject ret = buildStatusObject();
            ret.put("requested", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @ActivityCallback
    private void defaultSmsRoleCallback(PluginCall call, ActivityResult result) {
        JSObject ret = buildStatusObject();
        ret.put("requested", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", ctx.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openSmsInboxActivity(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, BriivuSmsActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            ctx.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openMainBriivuActivity(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            ctx.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    // =========================================================================
    // HARDWARE-ENCRYPTED LOCAL VAULT (noBackupFilesDir + Android Keystore AES)
    // =========================================================================

    private SecretKey getOrCreateVaultKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        try {
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
            KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
            kg.init(spec);
            return kg.generateKey();
        } catch (Exception e) {
            Log.w(TAG, "256-bit Keystore key fallback to 128-bit: " + e.getMessage());
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
            KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(128)
                .build();
            kg.init(spec);
            return kg.generateKey();
        }
    }

    private static boolean hasV2Magic(byte[] data) {
        if (data == null || data.length < VAULT_V2_MAGIC.length) return false;
        for (int i = 0; i < VAULT_V2_MAGIC.length; i++) {
            if (data[i] != VAULT_V2_MAGIC[i]) return false;
        }
        return true;
    }

    private static int readIntBE(byte[] data, int offset) {
        return ((data[offset] & 0xFF) << 24)
            | ((data[offset + 1] & 0xFF) << 16)
            | ((data[offset + 2] & 0xFF) << 8)
            | (data[offset + 3] & 0xFF);
    }

    private static void writeIntBE(ByteArrayOutputStream out, int v) {
        out.write((v >>> 24) & 0xFF);
        out.write((v >>> 16) & 0xFF);
        out.write((v >>> 8) & 0xFF);
        out.write(v & 0xFF);
    }

    private File getVaultFile() {
        return new File(getContext().getNoBackupFilesDir(), VAULT_FILE);
    }

    @PluginMethod
    public void loadLocalStore(PluginCall call) {
        synchronized (VAULT_LOCK) {
            JSObject ret = new JSObject();
            try {
                File file = getVaultFile();
                if (!file.exists()) {
                    ret.put("json", "");
                    call.resolve(ret);
                    return;
                }
                byte[] data;
                try (FileInputStream fis = new FileInputStream(file);
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = fis.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                    }
                    data = bos.toByteArray();
                }

                SecretKey key = getOrCreateVaultKey();
                if (hasV2Magic(data)) {
                    int pos = VAULT_V2_MAGIC.length;
                    ByteArrayOutputStream plainOut = new ByteArrayOutputStream();
                    while (pos + 4 <= data.length) {
                        int frameLen = readIntBE(data, pos);
                        pos += 4;
                        if (frameLen <= GCM_IV_LEN || pos + frameLen > data.length) {
                            throw new IllegalStateException("Corrupted vault chunk.");
                        }
                        byte[] iv = new byte[GCM_IV_LEN];
                        System.arraycopy(data, pos, iv, 0, GCM_IV_LEN);
                        byte[] ct = new byte[frameLen - GCM_IV_LEN];
                        System.arraycopy(data, pos + GCM_IV_LEN, ct, 0, ct.length);
                        pos += frameLen;

                        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
                        byte[] chunkPlain = cipher.doFinal(ct);
                        plainOut.write(chunkPlain);
                    }
                    ret.put("json", new String(plainOut.toByteArray(), StandardCharsets.UTF_8));
                    call.resolve(ret);
                    return;
                }

                // Legacy single-block V1 vault format
                if (data.length <= GCM_IV_LEN) {
                    ret.put("json", "");
                    call.resolve(ret);
                    return;
                }
                byte[] iv = new byte[GCM_IV_LEN];
                byte[] ciphertext = new byte[data.length - GCM_IV_LEN];
                System.arraycopy(data, 0, iv, 0, GCM_IV_LEN);
                System.arraycopy(data, GCM_IV_LEN, ciphertext, 0, ciphertext.length);

                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
                byte[] plaintext = cipher.doFinal(ciphertext);
                ret.put("json", new String(plaintext, StandardCharsets.UTF_8));
                call.resolve(ret);
            } catch (Exception e) {
                Log.w(TAG, "loadLocalStore error: " + e.getMessage());
                ret.put("json", "");
                ret.put("error", e.getMessage() != null ? e.getMessage() : "Vault read error");
                call.resolve(ret);
            }
        }
    }

    @PluginMethod
    public void saveLocalStore(PluginCall call) {
        String json = call.getString("json", "");
        synchronized (VAULT_LOCK) {
            JSObject ret = new JSObject();
            try {
                File file = getVaultFile();
                if (json == null || json.isEmpty()) {
                    if (file.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        file.delete();
                    }
                    ret.put("ok", true);
                    call.resolve(ret);
                    return;
                }

                byte[] plainBytes = json.getBytes(StandardCharsets.UTF_8);
                SecretKey key = getOrCreateVaultKey();
                ByteArrayOutputStream encoded = new ByteArrayOutputStream(plainBytes.length + 128);
                encoded.write(VAULT_V2_MAGIC);

                for (int offset = 0; offset < plainBytes.length; offset += VAULT_CHUNK_BYTES) {
                    int len = Math.min(VAULT_CHUNK_BYTES, plainBytes.length - offset);
                    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                    cipher.init(Cipher.ENCRYPT_MODE, key);
                    byte[] iv = cipher.getIV();
                    byte[] encrypted = cipher.doFinal(plainBytes, offset, len);
                    writeIntBE(encoded, iv.length + encrypted.length);
                    encoded.write(iv);
                    encoded.write(encrypted);
                }

                byte[] finalBytes = encoded.toByteArray();
                File dir = getContext().getNoBackupFilesDir();
                if (!dir.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    dir.mkdirs();
                }
                File tmp = new File(dir, VAULT_FILE + ".tmp");
                try (FileOutputStream fos = new FileOutputStream(tmp, false)) {
                    fos.write(finalBytes);
                    fos.getFD().sync();
                }
                if (!tmp.renameTo(file)) {
                    try (FileOutputStream fos = new FileOutputStream(file, false)) {
                        fos.write(finalBytes);
                        fos.getFD().sync();
                    }
                    //noinspection ResultOfMethodCallIgnored
                    tmp.delete();
                }
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                Log.w(TAG, "saveLocalStore error: " + e.getMessage());
                ret.put("ok", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "Vault write error");
                call.resolve(ret);
            }
        }
    }

    @PluginMethod
    public void clearLocalStore(PluginCall call) {
        synchronized (VAULT_LOCK) {
            JSObject ret = new JSObject();
            try {
                File file = getVaultFile();
                if (file.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    file.delete();
                }
                ret.put("ok", true);
            } catch (Exception e) {
                ret.put("ok", false);
                ret.put("error", e.getMessage());
            }
            call.resolve(ret);
        }
    }

    // =========================================================================
    // SIM SUBSCRIPTIONS (Multi-SIM selection for Bulk & Ordinary SMS)
    // =========================================================================

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void getSmsSubscriptions(PluginCall call) {
        JSArray sims = new JSArray();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1 &&
                isGranted(Manifest.permission.READ_CONTACTS)) {
                SubscriptionManager sm = (SubscriptionManager) getContext().getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
                if (sm != null) {
                    List<SubscriptionInfo> list = sm.getActiveSubscriptionInfoList();
                    if (list != null) {
                        for (SubscriptionInfo info : list) {
                            JSObject o = new JSObject();
                            o.put("subscriptionId", info.getSubscriptionId());
                            o.put("slotIndex", info.getSimSlotIndex());
                            o.put("displayName", info.getDisplayName() != null ? info.getDisplayName().toString() : ("SIM " + (info.getSimSlotIndex() + 1)));
                            o.put("carrierName", info.getCarrierName() != null ? info.getCarrierName().toString() : "");
                            sims.put(o);
                        }
                    }
                }
            }
        } catch (Exception e) {
            Log.d(TAG, "getSmsSubscriptions note: " + e.getMessage());
        }
        JSObject ret = new JSObject();
        ret.put("subscriptions", sims);
        call.resolve(ret);
    }

    // =========================================================================
    // LOCAL CONTACTS (Strictly on-device via READ_CONTACTS)
    // =========================================================================

    @PluginMethod
    public void getDeviceContacts(PluginCall call) {
        if (!isGranted(Manifest.permission.READ_CONTACTS)) {
            JSObject ret = new JSObject();
            ret.put("contacts", new JSArray());
            ret.put("error", "Contacts permission not granted.");
            call.resolve(ret);
            return;
        }
        String query = call.getString("query", "");
        String qLower = query != null ? query.trim().toLowerCase(Locale.ROOT) : "";
        int limit = Math.max(1, Math.min(5000, call.getInt("limit", 2500)));

        getBridge().execute(() -> {
            JSArray results = new JSArray();
            Set<String> seen = new HashSet<>();
            try {
                ContentResolver cr = getContext().getContentResolver();
                String[] projection = new String[] {
                    ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
                };
                try (Cursor c = cr.query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    projection,
                    null,
                    null,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
                )) {
                    if (c != null) {
                        int idxId = c.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.CONTACT_ID);
                        int idxName = c.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                        int idxNum = c.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER);
                        while (c.moveToNext() && results.length() < limit) {
                            String rawNum = c.getString(idxNum);
                            if (rawNum == null) continue;
                            String cleanNum = rawNum.replaceAll("[\\s()-]+", "").trim();
                            if (cleanNum.isEmpty()) continue;
                            String normKey = cleanNum.replaceAll("[^\\d+]", "");
                            if (!seen.add(normKey)) continue;
                            String name = c.getString(idxName);
                            if (name == null || name.trim().isEmpty()) name = cleanNum;

                            if (!qLower.isEmpty()) {
                                String nLow = name.toLowerCase(Locale.ROOT);
                                String pLow = cleanNum.toLowerCase(Locale.ROOT);
                                if (!nLow.contains(qLower) && !pLow.contains(qLower)) continue;
                            }

                            JSObject item = new JSObject();
                            item.put("id", String.valueOf(c.getLong(idxId)) + "_" + normKey);
                            item.put("name", name.trim());
                            item.put("phone", cleanNum);
                            results.put(item);
                        }
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "getDeviceContacts error: " + e.getMessage());
            }
            JSObject ret = new JSObject();
            ret.put("contacts", results);
            call.resolve(ret);
        });
    }

    // =========================================================================
    // ORDINARY SMS INBOX (Reads/writes local Telephony.Sms provider directly)
    // =========================================================================

    private String lookupContactNameCached(ContentResolver cr, Map<String, String> cache, String address) {
        if (address == null || address.trim().isEmpty()) return "";
        String key = address.trim();
        if (cache.containsKey(key)) {
            return cache.get(key);
        }
        String resolved = "";
        if (isGranted(Manifest.permission.READ_CONTACTS)) {
            try {
                Uri uri = Uri.withAppendedPath(
                    ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                    Uri.encode(key)
                );
                try (Cursor c = cr.query(
                    uri,
                    new String[] { ContactsContract.PhoneLookup.DISPLAY_NAME },
                    null,
                    null,
                    null
                )) {
                    if (c != null && c.moveToFirst()) {
                        String n = c.getString(0);
                        if (n != null) resolved = n.trim();
                    }
                }
            } catch (Exception ignored) {
            }
        }
        cache.put(key, resolved);
        return resolved;
    }

    @PluginMethod
    public void getConversations(PluginCall call) {
        if (!isGranted(Manifest.permission.READ_SMS)) {
            JSObject ret = new JSObject();
            ret.put("conversations", new JSArray());
            ret.put("error", "SMS read permission not granted.");
            call.resolve(ret);
            return;
        }
        String query = call.getString("query", "");
        String qLower = query != null ? query.trim().toLowerCase(Locale.ROOT) : "";
        int limit = Math.max(1, Math.min(300, call.getInt("limit", 150)));

        getBridge().execute(() -> {
            JSArray out = new JSArray();
            try {
                ContentResolver cr = getContext().getContentResolver();
                Map<String, String> contactCache = new HashMap<>();
                Map<String, JSObject> threadMap = new LinkedHashMap<>();

                String[] projection = new String[] {
                    Telephony.Sms._ID,
                    Telephony.Sms.THREAD_ID,
                    Telephony.Sms.ADDRESS,
                    Telephony.Sms.BODY,
                    Telephony.Sms.DATE,
                    Telephony.Sms.READ,
                    Telephony.Sms.TYPE
                };
                try (Cursor c = cr.query(
                    Telephony.Sms.CONTENT_URI,
                    projection,
                    null,
                    null,
                    Telephony.Sms.DATE + " DESC"
                )) {
                    if (c != null) {
                        int idxThread = c.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID);
                        int idxAddr = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS);
                        int idxBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY);
                        int idxDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE);
                        int idxRead = c.getColumnIndexOrThrow(Telephony.Sms.READ);
                        int idxType = c.getColumnIndexOrThrow(Telephony.Sms.TYPE);

                        while (c.moveToNext()) {
                            String threadId = String.valueOf(c.getLong(idxThread));
                            String address = c.getString(idxAddr);
                            if (address == null || address.trim().isEmpty()) address = "Unknown";
                            String body = c.getString(idxBody);
                            if (body == null) body = "";
                            long date = c.getLong(idxDate);
                            boolean isRead = c.getInt(idxRead) == 1;
                            int type = c.getInt(idxType);

                            JSObject existing = threadMap.get(threadId);
                            if (existing == null) {
                                if (threadMap.size() >= limit && qLower.isEmpty()) {
                                    break;
                                }
                                String name = lookupContactNameCached(cr, contactCache, address);
                                JSObject conv = new JSObject();
                                conv.put("threadId", threadId);
                                conv.put("address", address);
                                conv.put("displayName", name.isEmpty() ? address : name);
                                conv.put("snippet", body);
                                conv.put("timestamp", date);
                                conv.put("unreadCount", (!isRead && type == Telephony.Sms.MESSAGE_TYPE_INBOX) ? 1 : 0);
                                conv.put("messageCount", 1);
                                conv.put("matchedQuery", qLower.isEmpty()
                                    || address.toLowerCase(Locale.ROOT).contains(qLower)
                                    || name.toLowerCase(Locale.ROOT).contains(qLower)
                                    || body.toLowerCase(Locale.ROOT).contains(qLower));
                                threadMap.put(threadId, conv);
                            } else {
                                existing.put("messageCount", existing.getInteger("messageCount", 0) + 1);
                                if (!isRead && type == Telephony.Sms.MESSAGE_TYPE_INBOX) {
                                    existing.put("unreadCount", existing.getInteger("unreadCount", 0) + 1);
                                }
                                if (!qLower.isEmpty() && !Boolean.TRUE.equals(existing.getBool("matchedQuery"))) {
                                    if (body.toLowerCase(Locale.ROOT).contains(qLower)) {
                                        existing.put("matchedQuery", true);
                                    }
                                }
                            }
                        }
                    }
                }

                for (JSObject conv : threadMap.values()) {
                    if (qLower.isEmpty() || Boolean.TRUE.equals(conv.getBool("matchedQuery"))) {
                        conv.remove("matchedQuery");
                        out.put(conv);
                        if (out.length() >= limit) break;
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "getConversations error: " + e.getMessage());
            }
            JSObject ret = new JSObject();
            ret.put("conversations", out);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getThreadMessages(PluginCall call) {
        if (!isGranted(Manifest.permission.READ_SMS)) {
            JSObject ret = new JSObject();
            ret.put("messages", new JSArray());
            ret.put("error", "SMS read permission not granted.");
            call.resolve(ret);
            return;
        }
        String threadId = call.getString("threadId", "");
        String address = call.getString("address", "");
        int limit = Math.max(1, Math.min(500, call.getInt("limit", 250)));

        getBridge().execute(() -> {
            JSArray out = new JSArray();
            try {
                ContentResolver cr = getContext().getContentResolver();
                String selection = null;
                String[] selectionArgs = null;
                if (threadId != null && !threadId.trim().isEmpty()) {
                    selection = Telephony.Sms.THREAD_ID + " = ?";
                    selectionArgs = new String[] { threadId.trim() };
                } else if (address != null && !address.trim().isEmpty()) {
                    selection = Telephony.Sms.ADDRESS + " = ?";
                    selectionArgs = new String[] { address.trim() };
                } else {
                    JSObject ret = new JSObject();
                    ret.put("messages", out);
                    call.resolve(ret);
                    return;
                }

                String[] projection = new String[] {
                    Telephony.Sms._ID,
                    Telephony.Sms.THREAD_ID,
                    Telephony.Sms.ADDRESS,
                    Telephony.Sms.BODY,
                    Telephony.Sms.DATE,
                    Telephony.Sms.READ,
                    Telephony.Sms.TYPE,
                    Telephony.Sms.STATUS
                };
                try (Cursor c = cr.query(
                    Telephony.Sms.CONTENT_URI,
                    projection,
                    selection,
                    selectionArgs,
                    Telephony.Sms.DATE + " ASC"
                )) {
                    if (c != null) {
                        int count = c.getCount();
                        if (count > limit) {
                            c.moveToPosition(count - limit - 1);
                        }
                        int idxId = c.getColumnIndexOrThrow(Telephony.Sms._ID);
                        int idxThread = c.getColumnIndexOrThrow(Telephony.Sms.THREAD_ID);
                        int idxAddr = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS);
                        int idxBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY);
                        int idxDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE);
                        int idxRead = c.getColumnIndexOrThrow(Telephony.Sms.READ);
                        int idxType = c.getColumnIndexOrThrow(Telephony.Sms.TYPE);

                        while (c.moveToNext()) {
                            int type = c.getInt(idxType);
                            String dir = type == Telephony.Sms.MESSAGE_TYPE_INBOX ? "in" : "out";
                            String status = type == Telephony.Sms.MESSAGE_TYPE_FAILED
                                ? "failed"
                                : type == Telephony.Sms.MESSAGE_TYPE_OUTBOX
                                ? "sending"
                                : "sent";
                            JSObject msg = new JSObject();
                            msg.put("id", String.valueOf(c.getLong(idxId)));
                            msg.put("threadId", String.valueOf(c.getLong(idxThread)));
                            msg.put("address", c.getString(idxAddr) != null ? c.getString(idxAddr) : "");
                            msg.put("body", c.getString(idxBody) != null ? c.getString(idxBody) : "");
                            msg.put("timestamp", c.getLong(idxDate));
                            msg.put("read", c.getInt(idxRead) == 1);
                            msg.put("direction", dir);
                            msg.put("status", status);
                            out.put(msg);
                        }
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "getThreadMessages error: " + e.getMessage());
            }
            JSObject ret = new JSObject();
            ret.put("messages", out);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void sendSms(PluginCall call) {
        if (!isGranted(Manifest.permission.SEND_SMS)) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", "SEND_SMS permission is required to send messages.");
            call.resolve(ret);
            return;
        }
        String address = call.getString("address", "");
        String body = call.getString("body", "");
        int subscriptionId = call.getInt("subscriptionId", -1);

        if (address == null || address.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", "Recipient phone number is required.");
            call.resolve(ret);
            return;
        }
        if (body == null || body.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", "Message body cannot be empty.");
            call.resolve(ret);
            return;
        }

        final String cleanAddr = address.trim();
        final Context ctx = getContext();

        try {
            SmsManager smsManager;
            if (subscriptionId >= 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                SmsManager base = ctx.getSystemService(SmsManager.class);
                smsManager = base != null ? base.createForSubscriptionId(subscriptionId) : SmsManager.getDefault();
            } else if (subscriptionId >= 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                smsManager = SmsManager.getSmsManagerForSubscriptionId(subscriptionId);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                smsManager = ctx.getSystemService(SmsManager.class);
            } else {
                smsManager = SmsManager.getDefault();
            }
            if (smsManager == null) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("error", "SMS radio service is unavailable on this device.");
                call.resolve(ret);
                return;
            }

            ArrayList<String> parts = smsManager.divideMessage(body);
            final int totalParts = Math.max(1, parts.size());
            final String action = "com.brivu.myapp.SMS_SENT_" + UUID.randomUUID().toString();
            final AtomicInteger completed = new AtomicInteger(0);
            final AtomicBoolean failed = new AtomicBoolean(false);
            final AtomicBoolean resolved = new AtomicBoolean(false);
            final StringBuilder failReason = new StringBuilder();

            final BroadcastReceiver[] holder = new BroadcastReceiver[1];
            final Runnable finishSend = () -> {
                if (!resolved.compareAndSet(false, true)) return;
                try {
                    if (holder[0] != null) ctx.unregisterReceiver(holder[0]);
                } catch (Exception ignored) {
                }
                long now = System.currentTimeMillis();
                String insertedId = "";
                if (!failed.get() && isDefaultSmsApp()) {
                    try {
                        ContentValues values = new ContentValues();
                        values.put(Telephony.Sms.Sent.ADDRESS, cleanAddr);
                        values.put(Telephony.Sms.Sent.BODY, body);
                        values.put(Telephony.Sms.Sent.DATE, now);
                        values.put(Telephony.Sms.Sent.READ, 1);
                        values.put(Telephony.Sms.Sent.SEEN, 1);
                        values.put(Telephony.Sms.Sent.TYPE, Telephony.Sms.MESSAGE_TYPE_SENT);
                        Uri uri = ctx.getContentResolver().insert(Telephony.Sms.Sent.CONTENT_URI, values);
                        if (uri != null && uri.getLastPathSegment() != null) {
                            insertedId = uri.getLastPathSegment();
                        }
                    } catch (Exception e) {
                        Log.w(TAG, "Sent SMS insert note: " + e.getMessage());
                    }
                }
                JSObject ret = new JSObject();
                ret.put("ok", !failed.get());
                ret.put("timestamp", now);
                ret.put("id", insertedId);
                if (failed.get()) {
                    ret.put("error", failReason.length() > 0 ? failReason.toString() : "Carrier failed to send SMS.");
                }
                call.resolve(ret);
            };

            holder[0] = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    int rc = getResultCode();
                    if (rc != Activity.RESULT_OK) {
                        failed.set(true);
                        if (failReason.length() == 0) {
                            if (rc == SmsManager.RESULT_ERROR_NO_SERVICE) {
                                failReason.append("No mobile network service.");
                            } else if (rc == SmsManager.RESULT_ERROR_RADIO_OFF) {
                                failReason.append("Airplane mode is on or radio is off.");
                            } else if (rc == SmsManager.RESULT_ERROR_NULL_PDU) {
                                failReason.append("Invalid SMS message format.");
                            } else {
                                failReason.append("Generic SMS send failure (code ").append(rc).append(").");
                            }
                        }
                    }
                    if (completed.incrementAndGet() >= totalParts) {
                        finishSend.run();
                    }
                }
            };

            ContextCompat.registerReceiver(
                ctx,
                holder[0],
                new IntentFilter(action),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );

            ArrayList<PendingIntent> sentIntents = new ArrayList<>(totalParts);
            for (int i = 0; i < totalParts; i++) {
                Intent sentIntent = new Intent(action);
                sentIntent.setPackage(ctx.getPackageName());
                sentIntents.add(
                    PendingIntent.getBroadcast(
                        ctx,
                        i,
                        sentIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    )
                );
            }

            if (totalParts == 1) {
                smsManager.sendTextMessage(cleanAddr, null, body, sentIntents.get(0), null);
            } else {
                smsManager.sendMultipartTextMessage(cleanAddr, null, parts, sentIntents, null);
            }

            // Safety timeout so campaign sending never hangs if carrier suppresses broadcast
            mainHandler.postDelayed(() -> {
                if (!resolved.get()) {
                    finishSend.run();
                }
            }, 18000);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "Could not send SMS.");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void markThreadRead(PluginCall call) {
        JSObject ret = new JSObject();
        if (!isDefaultSmsApp()) {
            ret.put("ok", false);
            ret.put("reason", "NOT_DEFAULT_SMS");
            call.resolve(ret);
            return;
        }
        String threadId = call.getString("threadId", "");
        String address = call.getString("address", "");
        try {
            ContentValues cv = new ContentValues();
            cv.put(Telephony.Sms.READ, 1);
            cv.put(Telephony.Sms.SEEN, 1);
            int updated = 0;
            if (threadId != null && !threadId.trim().isEmpty()) {
                updated = getContext().getContentResolver().update(
                    Telephony.Sms.Inbox.CONTENT_URI,
                    cv,
                    Telephony.Sms.THREAD_ID + " = ? AND " + Telephony.Sms.READ + " = 0",
                    new String[] { threadId.trim() }
                );
            } else if (address != null && !address.trim().isEmpty()) {
                updated = getContext().getContentResolver().update(
                    Telephony.Sms.Inbox.CONTENT_URI,
                    cv,
                    Telephony.Sms.ADDRESS + " = ? AND " + Telephony.Sms.READ + " = 0",
                    new String[] { address.trim() }
                );
            }
            ret.put("ok", true);
            ret.put("updated", updated);
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void deleteThread(PluginCall call) {
        JSObject ret = new JSObject();
        if (!isDefaultSmsApp()) {
            ret.put("ok", false);
            ret.put("error", "Make Briivu your default SMS app to delete conversations.");
            call.resolve(ret);
            return;
        }
        String threadId = call.getString("threadId", "");
        if (threadId == null || threadId.trim().isEmpty()) {
            ret.put("ok", false);
            ret.put("error", "Thread ID is required.");
            call.resolve(ret);
            return;
        }
        try {
            int deleted = getContext().getContentResolver().delete(
                Telephony.Sms.CONTENT_URI,
                Telephony.Sms.THREAD_ID + " = ?",
                new String[] { threadId.trim() }
            );
            ret.put("ok", true);
            ret.put("deleted", deleted);
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void deleteMessage(PluginCall call) {
        JSObject ret = new JSObject();
        if (!isDefaultSmsApp()) {
            ret.put("ok", false);
            ret.put("error", "Make Briivu your default SMS app to delete messages.");
            call.resolve(ret);
            return;
        }
        String msgId = call.getString("messageId", "");
        if (msgId == null || msgId.trim().isEmpty()) {
            ret.put("ok", false);
            ret.put("error", "Message ID is required.");
            call.resolve(ret);
            return;
        }
        try {
            int deleted = getContext().getContentResolver().delete(
                Uri.withAppendedPath(Telephony.Sms.CONTENT_URI, msgId.trim()),
                null,
                null
            );
            ret.put("ok", true);
            ret.put("deleted", deleted);
        } catch (Exception e) {
            ret.put("ok", false);
            ret.put("error", e.getMessage());
        }
        call.resolve(ret);
    }
}
