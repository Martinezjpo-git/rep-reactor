package com.repreactor.app;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.ScrollView;
import android.widget.TextView;

public final class PrivacyActivity extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        int side = Math.round(24 * getResources().getDisplayMetrics().density);
        TextView text = new TextView(this);
        text.setPadding(side, side, side, side);
        boolean dark = UiAppearance.dark(this);
        UiAppearance.systemBars(this, dark);
        text.setTextColor(dark ? Color.rgb(251, 243, 255) : Color.rgb(38, 22, 47));
        text.setTextSize(17);
        text.setText(UiAppearance.localized(this).getString(R.string.health_privacy));
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(UiAppearance.background(dark));
        scroll.addView(text);
        scroll.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        setContentView(scroll);
    }
}
