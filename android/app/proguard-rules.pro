# Keep Solana MWA & OkHttp classes intact if minification is enabled later
-keep class com.solana.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
