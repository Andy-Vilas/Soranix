package com.soranix.mobile;

import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private final PageRetry retry = new PageRetry();
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SoranixNative.class);
        super.onCreate(savedInstanceState);
        // Spotify's sign-in sends you back to https://127.0.0.1/?code=...: that's this app's own
        // page, but the redirect after Spotify's form goes out to the network (nothing is there,
        // "connection refused"); loaded again from here, the app serves it and the sign-in ends
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            // Android can stop the page's process to free memory (on small devices, while the
            // hidden pages play). Left alone, the whole app goes down with it, and a few of those
            // in a row get the app blocked from starting (a white screen until the device
            // restarts). Instead the player page starts again (the music too, from Soranix's
            // saved state), and the hidden pages are rebuilt when they're next asked for.
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                android.util.Log.w("Soranix", "page process gone (crashed: " + detail.didCrash() + "): starting again");
                SoranixNative.resetHidden();
                recreate();
                return true;
            }
            // Spotify's sign-in sends the page back to https://127.0.0.1/?code=... with a redirect,
            // and the app never gets to serve a redirect's address (shouldInterceptRequest isn't
            // asked): the web view looks for a real server there, "connection refused". The retry
            // below races the error page and doesn't always win (it lost on a Galaxy Tab S6 Lite,
            // web view 158). Caught here instead, before it leaves, and opened by the app itself:
            // the app's page every time, and the sign-in ends.
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String u = request.getUrl().toString();
                if (request.isForMainFrame() && request.isRedirect() && u.startsWith("https://127.0.0.1/")) {
                    android.util.Log.i("Soranix", "sent back to the player page: opening it");
                    view.post(() -> view.loadUrl(u));
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, request);
            }
            // The player page failing to load: loaded again after a pause, three times at most
            // (PageRetry), not forever
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (url.startsWith("https://127.0.0.1/")) retry.started();
                super.onPageStarted(view, url, favicon);
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                if (url.startsWith("https://127.0.0.1/")) retry.finished();
                super.onPageFinished(view, url);
            }
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                String u = request.getUrl().toString();
                if (request.isForMainFrame() && u.startsWith("https://127.0.0.1/")) {
                    retry.failed();
                    long wait = retry.next();
                    android.util.Log.w("Soranix", "the player page didn't load (" + error.getDescription() + ")" + (wait < 0 ? ": no more tries" : ": again in " + wait + " ms"));
                    if (wait >= 0) { view.postDelayed(() -> view.loadUrl(u), wait); return; }
                }
                super.onReceivedError(view, request, error);
            }
        });
        // Spotify's player plays protected (DRM) audio: the web view asks the app first
        bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(bridge) {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(r)) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID});
                        return;
                    }
                }
                super.onPermissionRequest(request);
            }
        });
    }
}
