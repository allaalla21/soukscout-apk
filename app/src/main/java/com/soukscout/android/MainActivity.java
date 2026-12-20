package com.soukscout.android;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.*;
import android.graphics.Typeface;
import android.text.InputType;
import org.mozilla.geckoview.*;

public class MainActivity extends Activity {
    private static GeckoRuntime runtime;
    private GeckoView geckoView;
    private GeckoSession session;
    private EditText address;
    private TextView status;
    private Button backButton, forwardButton;
    private boolean canGoBack = false, canGoForward = false;
    private static final int DARK = Color.rgb(11,30,28);
    private static final int GREEN = Color.rgb(22,160,133);

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(DARK);
        getWindow().setNavigationBarColor(DARK);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.WHITE);
        LinearLayout top = new LinearLayout(this); top.setPadding(10,10,10,8); top.setGravity(Gravity.CENTER_VERTICAL); top.setBackgroundColor(DARK);
        backButton = button("‹"); forwardButton = button("›"); Button back = backButton, forward = forwardButton, reload = button("↻");
        address = new EditText(this); address.setSingleLine(true); address.setTextColor(Color.WHITE); address.setHintTextColor(0xffb8cbc7); address.setHint("Search or enter website"); address.setTextSize(14); address.setInputType(InputType.TYPE_TEXT_VARIATION_URI); address.setImeOptions(EditorInfo.IME_ACTION_GO);
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(0, dp(44), 1); ap.setMargins(6,0,6,0); top.addView(back); top.addView(address,ap); top.addView(forward); top.addView(reload);
        root.addView(top);
        LinearLayout shortcuts = new LinearLayout(this); shortcuts.setPadding(8,5,8,5); shortcuts.setBackgroundColor(0xffeef4f2);
        addShortcut(shortcuts,"Meta Ads", "https://www.facebook.com/ads/library/"); addShortcut(shortcuts,"TikTok Library", "https://library.tiktok.com/"); addShortcut(shortcuts,"Creative Center", "https://ads.tiktok.com/business/creativecenter/");
        root.addView(shortcuts);
        status = new TextView(this); status.setText("SoukScout extension is starting…"); status.setTextColor(0xff52635f); status.setTextSize(11); status.setPadding(12,4,12,4); root.addView(status);
        geckoView = new GeckoView(this); root.addView(geckoView,new LinearLayout.LayoutParams(-1,0,1)); setContentView(root);

        if (runtime == null) runtime = GeckoRuntime.create(this);
        session = new GeckoSession();
        session.setContentDelegate(new GeckoSession.ContentDelegate() {});
        session.setNavigationDelegate(new GeckoSession.NavigationDelegate() {
            @Override public void onCanGoBack(GeckoSession s, boolean value) {
                canGoBack = value;
                runOnUiThread(() -> backButton.setEnabled(value));
            }
            @Override public void onCanGoForward(GeckoSession s, boolean value) {
                canGoForward = value;
                runOnUiThread(() -> forwardButton.setEnabled(value));
            }
        });
        session.open(runtime); geckoView.setSession(session);
        runtime.getWebExtensionController().ensureBuiltIn("resource://android/assets/extensions/soukscout/", "soukscout@local.extension")
            .accept(ext -> runOnUiThread(() -> status.setText("SoukScout extension ready · v" + ext.metaData.version)), err -> runOnUiThread(() -> status.setText("Extension install error: " + err.getMessage())));
        back.setOnClickListener(v -> { if(canGoBack) session.goBack(); });
        forward.setOnClickListener(v -> { if(canGoForward) session.goForward(); });
        reload.setOnClickListener(v -> session.reload());
        address.setOnEditorActionListener((v, action, event) -> { if(action == EditorInfo.IME_ACTION_GO || action == EditorInfo.IME_ACTION_DONE) { load(address.getText().toString()); return true; } return false; });
        load("https://www.facebook.com/ads/library/");
    }
    private void load(String value) {
        String url=value.trim(); if(url.isEmpty()) return;
        if(!url.contains("://")) { if(url.contains(".") && !url.contains(" ")) url="https://"+url; else url="https://www.google.com/search?q="+url.replace(" ","+"); }
        address.setText(url); session.loadUri(url);
    }
    private Button button(String text) { Button b=new Button(this); b.setText(text); b.setTextColor(Color.WHITE); b.setTextSize(20); b.setMinWidth(dp(38)); b.setPadding(3,0,3,0); b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(DARK)); return b; }
    private void addShortcut(LinearLayout row,String label,String url) { Button b=new Button(this); b.setText(label); b.setTextSize(10); b.setAllCaps(false); b.setTextColor(DARK); b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xffdcebe6)); b.setOnClickListener(v -> load(url)); row.addView(b,new LinearLayout.LayoutParams(0,dp(42),1)); }
    private int dp(int v) { return (int)(v*getResources().getDisplayMetrics().density); }
    @Override public void onBackPressed() { if(session!=null && canGoBack) session.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { if(session!=null) { geckoView.releaseSession(); session.close(); } super.onDestroy(); }
}
