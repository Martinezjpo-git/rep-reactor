package com.repreactor.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.view.View;
import android.view.Window;
import java.util.Locale;

final class UiAppearance {
    static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("appearance", Context.MODE_PRIVATE);
    }

    static boolean dark(Context context) {
        return settings(context).getBoolean("dark", true);
    }

    static boolean systemDark(Configuration configuration) {
        return (configuration.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    static Context localized(Context context) {
        String language = settings(context).getString("language", "en");
        Configuration config = new Configuration(context.getResources().getConfiguration());
        config.setLocale(Locale.forLanguageTag(language));
        return context.createConfigurationContext(config);
    }

    static int background(boolean dark) {
        return dark ? Color.rgb(16, 12, 22) : Color.rgb(247, 248, 252);
    }

    static void systemBars(Activity activity, boolean dark) {
        Window window = activity.getWindow();
        window.setStatusBarColor(background(dark));
        window.setNavigationBarColor(dark ? Color.rgb(23, 16, 31) : Color.rgb(255, 255, 255));
        View decor = window.getDecorView();
        int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        decor.setSystemUiVisibility((decor.getSystemUiVisibility() & ~mask) | (dark ? 0 : mask));
    }

    private UiAppearance() {}
}
