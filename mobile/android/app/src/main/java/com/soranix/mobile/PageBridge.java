package com.soranix.mobile;

import android.webkit.JavascriptInterface;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * What the page asks of Android, and Android's answers: the other end of web/host-bridge.js (what
 * Capacitor's JavaScript was). The page's web view has this as SxBridge: call(id, plugin, method,
 * argsJson) and listen(plugin, event), both called on a web view thread. Each call is handed to the
 * handler with a Reply, which can be answered at once or later, on any thread, once. An answer, and
 * what Android tells the page (emit), go back to the page as a line of JavaScript for the page's
 * own run().
 */
final class PageBridge {
    /** Runs JavaScript in the page (the page's side makes sure it is the main thread). */
    interface Page { void run(String js); }

    /** What is asked: plugin.method(args). Answer with the reply; a throw rejects the call. */
    interface Handler { void handle(String plugin, String method, JSONObject args, Reply reply) throws Exception; }

    /** The answer to one call: once only, from any thread. */
    interface Reply {
        void resolve(JSONObject result);
        void reject(String message, String code);
    }

    private final Page page;
    private final Handler handler;
    private final Set<String> listening = ConcurrentHashMap.newKeySet();

    PageBridge(Page page, Handler handler) { this.page = page; this.handler = handler; }

    @JavascriptInterface
    public void call(String id, String plugin, String method, String argsJson) {
        Reply reply = new Reply() {
            private final AtomicBoolean done = new AtomicBoolean();
            @Override public void resolve(JSONObject result) {
                if (done.compareAndSet(false, true)) answer(id, true, result == null ? "{}" : result.toString());
            }
            @Override public void reject(String message, String code) {
                if (!done.compareAndSet(false, true)) return;
                JSONObject e = new JSONObject();
                try {
                    e.put("message", message == null ? "failed" : message);
                    if (code != null) e.put("code", code);
                } catch (JSONException ignored) { }
                answer(id, false, e.toString());
            }
        };
        JSONObject args;
        try {
            args = new JSONObject(argsJson == null || argsJson.isEmpty() ? "{}" : argsJson);
        } catch (JSONException e) {
            reply.reject("bad arguments for " + plugin + "." + method, "BadArguments");
            return;
        }
        try {
            handler.handle(plugin, method, args, reply);
        } catch (Exception e) {
            reply.reject(String.valueOf(e.getMessage()), e.getClass().getSimpleName());
        }
    }

    @JavascriptInterface
    public void listen(String plugin, String event) { listening.add(plugin + "." + event); }

    boolean listening(String plugin, String event) { return listening.contains(plugin + "." + event); }

    /** The page is a new document (it loaded, or loaded again): what the old one listened to is gone. */
    void reset() { listening.clear(); }

    /** Tells the page, if it listens to this. */
    void emit(String plugin, String event, JSONObject data) {
        if (!listening(plugin, event)) return;
        page.run("__sxHost.emit(" + quote(plugin) + "," + quote(event) + "," + quote(data == null ? "{}" : data.toString()) + ")");
    }

    /** A JavaScript string literal (Android's JSON writer leaves the line and paragraph separators raw, which old engines end a string at). */
    private static String quote(String s) {
        return JSONObject.quote(s).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
    }

    private void answer(String id, boolean ok, String json) {
        page.run("__sxHost.reply(" + quote(id) + "," + ok + "," + quote(json) + ")");
    }
}
