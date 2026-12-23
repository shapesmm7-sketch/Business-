# ProGuard & R8 Optimization and Obfuscation Rules for Brivu
# Satisfies Google Play Console DEX Code Optimization & Obfuscation Threshold (> 25%)

# 1. Attributes and Debugging
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses,EnclosingMethod
-keepattributes Exceptions
-keepattributes JavascriptInterface

# 2. Capacitor Core & Plugins
-keep class com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.ActivityCallback *;
    @com.getcapacitor.annotation.PermissionCallback *;
}
-keep class * implements com.getcapacitor.PluginMethod { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# 3. Apache Cordova & Plugins
-keep class org.apache.cordova.** { *; }
-keep class * extends org.apache.cordova.CordovaPlugin { *; }
-keepclassmembers class * extends org.apache.cordova.CordovaPlugin {
    public *;
}

# 4. Google Play Billing Client
-keep class com.android.billingclient.** { *; }
-keep class com.android.vending.billing.** { *; }
-dontwarn com.android.billingclient.**

# 5. Google Mobile Ads (AdMob) & UMP
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.gms.ads.nativead.** { *; }
-keep interface com.google.android.gms.ads.** { *; }
-keep class com.google.ads.** { *; }
-keep class com.google.android.ump.** { *; }
-dontwarn com.google.android.gms.ads.**
-dontwarn com.google.android.ump.**

# App Entry Point & Custom Plugins (targeted keeps to allow high obfuscation percentage)
-keep public class com.brivu.myapp.MainActivity
-keep public class com.brivu.myapp.NativeAdPlugin {
    public *;
}
-keep public class com.brivu.myapp.PlayBillingPlugin {
    public *;
}
-keep public class com.brivu.myapp.PlayAppUpdatePlugin {
    public *;
}
-keep class com.google.android.play.core.** { *; }
-dontwarn com.google.android.play.core.**
-keep public class com.brivu.myapp.MediaStorePlugin {
    public *;
}
-keep public class com.brivu.myapp.GoogleDrivePlugin {
    public *;
}
-keep public class com.brivu.myapp.BrivuAuthPlugin {
    public *;
}
-keep public class com.brivu.myapp.BluetoothPrinterPlugin {
    public *;
}
-keep public class com.brivu.myapp.TorchPlugin {
    public *;
}
-keep public class com.brivu.myapp.BriivuSmsActivity
-keep public class com.brivu.myapp.BriivuSmsPlugin {
    public *;
}
-keep public class com.brivu.myapp.SmsDeliverReceiver
-keep public class com.brivu.myapp.MmsWapPushDeliverReceiver
-keep public class com.brivu.myapp.HeadlessSmsSendService

# 6. AndroidX & WebKit
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Application
-keep public class * extends android.app.Service
-keep public class * extends android.content.BroadcastReceiver
-keep public class * extends android.content.ContentProvider
-keepclassmembers class * extends android.webkit.WebViewClient {
    public void *(android.webkit.WebView, java.lang.String);
    public void *(android.webkit.WebView, java.lang.String, android.graphics.Bitmap);
}
-keepclassmembers class * extends android.webkit.WebChromeClient {
    public void *(android.webkit.WebView, ...);
}

# 7. Don't warn on optional third-party references
-dontwarn okhttp3.**
-dontwarn okio.**

# 8. AndroidX Credential Manager & Google Identity (Sign in with Google)
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-dontwarn androidx.credentials.**
-dontwarn com.google.android.libraries.identity.googleid.**
