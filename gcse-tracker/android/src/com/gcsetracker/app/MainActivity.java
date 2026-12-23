package com.gcsetracker.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Opens the GCSE paper tracker. Papers sync through the tracker's page on
 * claude.ai, so the app shows that page in a custom tab of Chrome (or of the
 * default browser), which keeps the browser's claude.ai sign-in.
 */
public class MainActivity extends Activity {
    static final String TRACKER = "https://claude.ai/artifact/28AjAcgrDbmTdZ3udMn5Kn";
    static final String CHROME = "com.android.chrome";
    static final int OXBLOOD = 0xFF7A1F24;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            startActivity(tab(hasChrome() ? CHROME : null));
        } catch (ActivityNotFoundException e) {
            try {
                startActivity(tab(null));
            } catch (ActivityNotFoundException none) {
                Toast.makeText(getApplicationContext(), "Install Chrome to open the tracker", Toast.LENGTH_LONG).show();
            }
        }
        finish();
    }

    private Intent tab(String browser) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(TRACKER));
        Bundle session = new Bundle();
        session.putBinder("android.support.customtabs.extra.SESSION", null);
        i.putExtras(session);
        i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", OXBLOOD);
        i.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
        i.putExtra("android.support.customtabs.extra.ENABLE_URLBAR_HIDING", true);
        i.putExtra("androidx.browser.customtabs.extra.SHARE_STATE", 2);
        if (browser != null) i.setPackage(browser);
        return i;
    }

    private boolean hasChrome() {
        try {
            getPackageManager().getPackageInfo(CHROME, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }
}
