import SwiftUI
import Capacitor

/**
 * Eiga bridge-view controller som registrerer den native CloudKit-pluginen.
 *
 * CloudKitPlugin ligg i App-targeten (ikkje som npm-pakke), så ho er ikkje
 * med i packageClassList og blir dermed ikkje auto-registrert av
 * CapacitorBridge.registerPlugins(). Utan registrering kastar alle kall frå
 * JS ("CloudKit-plugin utilgjengelig"). Vi registrerer ho manuelt her —
 * i capacitorDidLoad(), som bridgeen kallar etter at både bru og webview er
 * klar, men før app-innhaldet lastast.
 */
class FjellVinBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(CloudKitPlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FjellVinBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
