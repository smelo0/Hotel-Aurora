package co.hotelaurora.app;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.tasks.Task;

@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    @PluginMethod
    public void signIn(PluginCall call) {
        String clientId = call.getString("clientId", "");
        if (clientId == null || clientId.trim().isEmpty()) {
            call.reject("Falta configurar el Client ID de Google.");
            return;
        }

        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(clientId.trim())
                .requestEmail()
                .build();

        GoogleSignInClient client = GoogleSignIn.getClient(getActivity(), gso);
        client.signOut().addOnCompleteListener(task -> {
            Intent signInIntent = client.getSignInIntent();
            startActivityForResult(call, signInIntent, "handleSignInResult");
        });
    }

    @ActivityCallback
    private void handleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Intent data = result.getData();
        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            if (account == null || account.getIdToken() == null || account.getIdToken().isEmpty()) {
                call.reject("Google no devolvió el token de identificación (idToken). Verifica la configuración OAuth en Google Cloud.");
                return;
            }
            JSObject res = new JSObject();
            res.put("idToken", account.getIdToken());
            res.put("email", account.getEmail() != null ? account.getEmail() : "");
            res.put("name", account.getDisplayName() != null ? account.getDisplayName() : "");
            call.resolve(res);
        } catch (ApiException e) {
            int code = e.getStatusCode();
            if (code == 12501 || code == CommonStatusCodes.CANCELED) {
                call.reject("Inicio de sesión con Google cancelado.");
            } else if (code == CommonStatusCodes.DEVELOPER_ERROR) {
                call.reject(
                    "Falta registrar el Cliente OAuth Android en Google Cloud Console (paquete: co.hotelaurora.app, código 10)."
                );
            } else if (code == CommonStatusCodes.NETWORK_ERROR) {
                call.reject("Error de red al conectar con los servicios de Google.");
            } else {
                call.reject("No se pudo iniciar sesión con Google (código " + code + ").");
            }
        }
    }
}
