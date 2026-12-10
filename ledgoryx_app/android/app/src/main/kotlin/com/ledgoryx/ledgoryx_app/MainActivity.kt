package com.ledgoryx.ledgoryx_app

import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.WindowManager
import io.flutter.embedding.android.FlutterFragmentActivity

/**
 * FlutterFragmentActivity: biometric (local_auth) के लिए ज़रूरी।
 * FLAG_SECURE: screenshot, screen recording और app-switcher preview बंद —
 * balance, codes और KYC details किसी को दिखें नहीं।
 *
 * सिर्फ debug build में बंद (developer UI के screenshots ले सके);
 * Play Store वाली release build में हमेशा चालू।
 */
class MainActivity : FlutterFragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val isDebugBuild = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (!isDebugBuild) {
            window.setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE,
            )
        }
    }
}
