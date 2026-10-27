package com.example.app;

import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Immersive")
public class ImmersivePlugin extends Plugin {

@PluginMethod
public void enter(PluginCall call) {
  getActivity().runOnUiThread(() -> {
    Window window = getActivity().getWindow();
    WindowCompat.setDecorFitsSystemWindows(window, false);

    WindowManager.LayoutParams attrs = window.getAttributes();
    attrs.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    window.setAttributes(attrs); // <- esto faltaba

    WindowInsetsControllerCompat c =
        WindowCompat.getInsetsController(window, window.getDecorView());
    c.setSystemBarsBehavior(
        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    c.hide(WindowInsetsCompat.Type.systemBars());

    // Quitar el margen que Capacitor deja para las barras
    View webView = getBridge().getWebView();
    ViewGroup.LayoutParams lp = webView.getLayoutParams();
    if (lp instanceof ViewGroup.MarginLayoutParams) {
      ((ViewGroup.MarginLayoutParams) lp).setMargins(0, 0, 0, 0);
      webView.setLayoutParams(lp);
    }
    call.resolve();
  });
}

  @PluginMethod
  public void exit(PluginCall call) {
    getActivity().runOnUiThread(() -> {
      Window window = getActivity().getWindow();
      WindowInsetsControllerCompat c =
          WindowCompat.getInsetsController(window, window.getDecorView());
      c.show(WindowInsetsCompat.Type.systemBars());
      call.resolve();
    });
  }
}