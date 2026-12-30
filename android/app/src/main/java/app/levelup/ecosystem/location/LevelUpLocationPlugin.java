package app.levelup.ecosystem.location;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor plugin exposing Android foreground GPS run tracking to RunningWorkspace.
 */
@CapacitorPlugin(name = "LevelUpLocation")
public class LevelUpLocationPlugin extends Plugin {
    @Override
    public void load() {
        LocationForegroundService.setListener(snapshot -> {
            notifyListeners("locationTick", snapshot);
        });
    }

    @Override
    protected void handleOnDestroy() {
        LocationForegroundService.setListener(null);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void startTracking(PluginCall call) {
        Context ctx = getContext();
        boolean hasFine = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) {
            JSObject out = new JSObject();
            out.put("started", false);
            out.put("error", "location_permission_required");
            call.resolve(out);
            return;
        }

        Intent intent = new Intent(ctx, LocationForegroundService.class);
        intent.setAction(LocationForegroundService.ACTION_START);
        intent.putExtra(LocationForegroundService.EXTRA_RUN_TYPE, call.getString("runType", "easy"));
        intent.putExtra(LocationForegroundService.EXTRA_TITLE, call.getString("title", "Running Session"));
        intent.putExtra(LocationForegroundService.EXTRA_UNIT, call.getString("unit", "km"));
        intent.putExtra(LocationForegroundService.EXTRA_AUTO_PAUSE, Boolean.TRUE.equals(call.getBoolean("autoPause", true)));
        ContextCompat.startForegroundService(ctx, intent);

        JSObject out = LocationForegroundService.getSnapshotObject();
        out.put("started", true);
        call.resolve(out);
    }

    @PluginMethod
    public void pauseTracking(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, LocationForegroundService.class);
        intent.setAction(LocationForegroundService.ACTION_PAUSE);
        ctx.startService(intent);
        call.resolve(LocationForegroundService.getSnapshotObject());
    }

    @PluginMethod
    public void resumeTracking(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, LocationForegroundService.class);
        intent.setAction(LocationForegroundService.ACTION_RESUME);
        ContextCompat.startForegroundService(ctx, intent);
        call.resolve(LocationForegroundService.getSnapshotObject());
    }

    @PluginMethod
    public void stopTracking(PluginCall call) {
        JSObject snapshot = LocationForegroundService.getSnapshotObject();
        Context ctx = getContext();
        Intent intent = new Intent(ctx, LocationForegroundService.class);
        intent.setAction(LocationForegroundService.ACTION_STOP);
        ctx.startService(intent);
        LocationForegroundService.resetSessionState();
        call.resolve(snapshot);
    }

    @PluginMethod
    public void getSnapshot(PluginCall call) {
        call.resolve(LocationForegroundService.getSnapshotObject());
    }
}
