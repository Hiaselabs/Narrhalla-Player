package de.narrhalla.player;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Update in der App (Klasse Updater) für die Web-Oberfläche: Version, Installieren, Fehlerprotokoll.
 * Fortschritt und Fehler kommen als Ereignis „update“ mit {state, msg} zurück.
 */
@CapacitorPlugin(name = "AppUpdate")
public class UpdatePlugin extends Plugin {
    private Updater updater;

    @Override
    public void load() {
        updater = new Updater(getActivity(), (state, msg) -> {
            JSObject data = new JSObject();
            data.put("state", state);
            data.put("msg", msg);
            notifyListeners("update", data, true);
        });
        updater.logCrashes();
        updater.register();
    }

    @Override
    protected void handleOnDestroy() {
        updater.unregister();
    }

    @PluginMethod
    public void version(PluginCall call) {
        call.resolve(new JSObject().put("version", updater.version()));
    }

    @PluginMethod
    public void installUpdate(PluginCall call) {
        updater.installUpdate(call.getString("url"));
        call.resolve();
    }

    @PluginMethod
    public void errorLog(PluginCall call) {
        call.resolve(new JSObject().put("log", updater.readLog()));
    }

    @PluginMethod
    public void clearErrorLog(PluginCall call) {
        updater.clearLog();
        call.resolve();
    }
}
