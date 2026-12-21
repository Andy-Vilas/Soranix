package com.soranix.mobile;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Capacitor's side of SoranixNative, until Capacitor goes: every call is handed to NativeApi (which
 * has all of it, and no Capacitor in it), and what NativeApi needs of its surroundings is answered
 * from Capacitor's plugin. NativeApiTest has the behaviour; this only forwards (and a test checks
 * that every method of NativeApi is forwarded).
 */
@CapacitorPlugin(name = "SoranixNative", permissions = {
        @Permission(alias = "microphone", strings = { android.Manifest.permission.RECORD_AUDIO }),
        // the phone's own music (Local player): Android 13 and later ask for music only
        @Permission(alias = "music", strings = { android.Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "storage", strings = { android.Manifest.permission.READ_EXTERNAL_STORAGE })
})
public class SoranixNative extends Plugin {
    private NativeApi api;
    private final Map<String, Runnable> afterPermission = new ConcurrentHashMap<>();

    /** The page is starting again (its process was stopped): the hidden pages go too. */
    static void resetHidden() { NativeApi.resetHidden(); }

    /** A call from Capacitor, as a Call. */
    static final class CapCall extends Call {
        final PluginCall origin;
        CapCall(PluginCall origin) {
            super(origin.getData(), new PageBridge.Reply() {
                @Override public void resolve(JSONObject result) {
                    try { origin.resolve(JSObject.fromJSONObject(result)); } catch (JSONException e) { origin.reject(String.valueOf(e.getMessage())); }
                }
                @Override public void reject(String message, String code) { origin.reject(message, code); }
            });
            this.origin = origin;
        }
    }

    @Override
    public void load() {
        api = new NativeApi(new NativeApi.Env() {
            @Override public android.content.Context context() { return getContext(); }
            @Override public android.app.Activity activity() { return getActivity(); }
            @Override public android.webkit.WebView page() { return getBridge().getWebView(); }
            @Override public void emit(String event, JSONObject data) {
                try { notifyListeners(event, JSObject.fromJSONObject(data)); } catch (JSONException e) { /* not JSON: nothing to tell */ }
            }
            @Override public void onUi(Runnable r) { getActivity().runOnUiThread(r); }
            @Override public boolean granted(String alias) { return getPermissionState(alias) == PermissionState.GRANTED; }
            @Override public void askPermission(String alias, Call call, Runnable then) {
                PluginCall origin = ((CapCall) call).origin;
                afterPermission.put(origin.getCallbackId(), then);
                requestPermissionForAlias(alias, origin, "permissionAnswered");
            }
        });
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        Runnable then = afterPermission.remove(call.getCallbackId());
        if (then != null) then.run();
    }

    private void run(String method, PluginCall call) { api.handle(method, new CapCall(call)); }

    @PluginMethod public void hiddenOpen(PluginCall call) { run("hiddenOpen", call); }
    @PluginMethod public void hiddenUa(PluginCall call) { run("hiddenUa", call); }
    @PluginMethod public void hiddenLoad(PluginCall call) { run("hiddenLoad", call); }
    @PluginMethod public void hiddenShow(PluginCall call) { run("hiddenShow", call); }
    @PluginMethod public void hiddenClose(PluginCall call) { run("hiddenClose", call); }
    @PluginMethod public void hiddenUrl(PluginCall call) { run("hiddenUrl", call); }
    @PluginMethod public void hiddenRun(PluginCall call) { run("hiddenRun", call); }
    @PluginMethod public void hiddenExec(PluginCall call) { run("hiddenExec", call); }
    @PluginMethod public void hasCookie(PluginCall call) { run("hasCookie", call); }
    @PluginMethod public void getCookies(PluginCall call) { run("getCookies", call); }
    @PluginMethod public void setCookie(PluginCall call) { run("setCookie", call); }
    @PluginMethod public void clearCookies(PluginCall call) { run("clearCookies", call); }
    @PluginMethod public void meterStart(PluginCall call) { run("meterStart", call); }
    @PluginMethod public void meterStop(PluginCall call) { run("meterStop", call); }
    @PluginMethod public void outputEq(PluginCall call) { run("outputEq", call); }
    @PluginMethod public void meterGain(PluginCall call) { run("meterGain", call); }
    @PluginMethod public void phoneMusic(PluginCall call) { run("phoneMusic", call); }
    @PluginMethod public void nowPlaying(PluginCall call) { run("nowPlaying", call); }
    @PluginMethod public void blowfish(PluginCall call) { run("blowfish", call); }
    @PluginMethod public void keep(PluginCall call) { run("keep", call); }
    @PluginMethod public void read(PluginCall call) { run("read", call); }
    @PluginMethod public void relay(PluginCall call) { run("relay", call); }
    @PluginMethod public void icyTitle(PluginCall call) { run("icyTitle", call); }
    @PluginMethod public void relayAllow(PluginCall call) { run("relayAllow", call); }
    @PluginMethod public void openUrl(PluginCall call) { run("openUrl", call); }
    @PluginMethod public void forget(PluginCall call) { run("forget", call); }
}
