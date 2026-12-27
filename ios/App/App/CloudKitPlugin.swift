import Foundation
import Capacitor
import CloudKit

/**
 * CloudKit-plugin for FjellVin-deling (Steg 3).
 *
 * Arkitektur: zones-deling (iOS 15+) av den eigna sona «fjellvin» i
 * private database, med ein CKShare med readWrite-tilgang. Heile
 * vin-/stad-objektet følgjer med som JSON i feltet «data» på ei generell
 * CellarItem-rekkord, slik at pluginen ikkje treng å kjenne til appens
 * skjema.
 *
 * Eigar vs. deltakar: CloudKit opprettar ei speilsona med same zoneName
 * («fjellvin») men anna zoneID i sharedCloudDatabase til deltakarar.
 * resolveSyncTarget kjenner dette automatisk opp:
 *   - Speilsona finst → deltakar → sharedCloudDatabase + speilsona si ID
 *   - Elles → eigar → privateCloudDatabase + eiga sona-ID
 *
 * MERK: Denne pluginen kan ikkje compile-testast her (krev Mac/Xcode).
 * Han blir validert via Codemagic-build og testing på to iPhone-ar.
 * Alle API-signaturar er verifiserte mot Apple-docs og Apples eigne
 * zone-deling-eksempel (apple/sample-cloudkit-zonesharing).
 */
@objc(CloudKitPlugin)
class CloudKitPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "CloudKitPlugin"
    let jsName = "CloudKit"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveRecords", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fetchChanges", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "createShare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acceptShare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareStatus", returnType: CAPPluginReturnPromise),
    ]

    private let container = CKContainer.default()

    private static let zoneName = "fjellvin"
    private static let ownerZoneID = CKRecordZone.ID(
        zoneName: zoneName,
        ownerName: CKCurrentUserDefaultName
    )

    // MARK: - Typer

    /** Database og sona denne eininga skal lese/skrive mot. */
    private struct SyncTarget {
        let database: CKDatabase
        let zoneID: CKRecordZone.ID
        /** true dersom eininga er deltakar (speilsona i shared database). */
        let isParticipant: Bool
    }

    // MARK: - isAvailable

    @objc func isAvailable(_ call: CAPPluginCall) {
        container.accountStatus { status, error in
            DispatchQueue.main.async {
                if let error = error {
                    call.reject(error.localizedDescription)
                    return
                }
                switch status {
                case .available:
                    call.resolve(["available": true])
                case .noAccount:
                    call.resolve(["available": false, "reason": "Ingen iCloud-konto er logget inn"])
                case .restricted:
                    call.resolve(["available": false, "reason": "iCloud er begrenset på denne enheten"])
                case .couldNotDetermine:
                    call.resolve(["available": false, "reason": "Kunne ikke bestemme iCloud-status"])
                case .temporarilyUnavailable:
                    call.resolve(["available": false, "reason": "iCloud er midlertidig utilgjengelig"])
                @unknown default:
                    call.resolve(["available": false, "reason": "Ukjent iCloud-status"])
                }
            }
        }
    }

    // MARK: - Synk-mål

    /**
     * Kjenner av om eininga er deltakar (speilsona «fjellvin» finst i
     * sharedCloudDatabase) eller eigar (eiga sona i privateCloudDatabase).
     * Feilar vi med å enumerere shared database, antek vi eigar –
     * då vil sync uansett feile trygt og bli prøvd på nytt.
     */
    private func resolveSyncTarget() async -> SyncTarget {
        do {
            let sharedZones = try await container.sharedCloudDatabase.allRecordZones()
            if let mirror = sharedZones.first(where: { $0.zoneID.zoneName == Self.zoneName }) {
                return SyncTarget(
                    database: container.sharedCloudDatabase,
                    zoneID: mirror.zoneID,
                    isParticipant: true
                )
            }
        } catch {
            // Fall tilbake til eigar – speilsona finst truleg ikkje.
        }
        return SyncTarget(
            database: container.privateCloudDatabase,
            zoneID: Self.ownerZoneID,
            isParticipant: false
        )
    }

    /** Oppretter sona «fjellvin» i private database om ho ikkje finst frå før. */
    private func ensureZone() async throws {
        let zone = CKRecordZone(zoneID: Self.ownerZoneID)
        // Custom zones i private database har zoneWideSharing som default —
        // capabilities er get-only, så vi kan (treng ikkje) setje han.
        _ = try await container.privateCloudDatabase.save(zone)
    }

    // MARK: - saveRecords

    @objc func saveRecords(_ call: CAPPluginCall) {
        // Rekkordene kjem som ein JSON-streng – robust broposting over bridge.
        guard let recordsJSON = call.getString("recordsJson"),
              let data = recordsJSON.data(using: .utf8),
              let recordsDict = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            call.reject("Mangler gyldig «recordsJson» i kallet")
            return
        }
        let deleteNames = call.getArray("deleteRecordNames", String.self) ?? []

        Task { [weak self] in
            guard let self = self else { return }
            let target = await self.resolveSyncTarget()

            // Eigaren må sikre at sona finst før vi lagre.
            if !target.isParticipant {
                do {
                    try await self.ensureZone()
                } catch {
                    call.reject(error.localizedDescription)
                    return
                }
            }

            self.performSave(
                recordsDict: recordsDict,
                deleteNames: deleteNames,
                target: target,
                call: call
            )
        }
    }

    private func performSave(
        recordsDict: [[String: Any]],
        deleteNames: [String],
        target: SyncTarget,
        call: CAPPluginCall
    ) {
        var recordsToSave: [CKRecord] = []
        for dict in recordsDict {
            guard let recordType = dict["recordType"] as? String,
                  let recordName = dict["recordName"] as? String else { continue }
            let recordID = CKRecord.ID(recordName: recordName, zoneID: target.zoneID)
            let record = CKRecord(recordType: recordType, recordID: recordID)
            if let fields = dict["fields"] as? [String: Any] {
                if let kind = fields["kind"] as? String { record["kind"] = kind }
                if let data = fields["data"] as? String { record["data"] = data }
                if let updatedAt = fields["updatedAt"] as? Double { record["updatedAt"] = updatedAt }
            }
            recordsToSave.append(record)
        }

        var recordIDsToDelete: [CKRecord.ID] = []
        for name in deleteNames {
            recordIDsToDelete.append(CKRecord.ID(recordName: name, zoneID: target.zoneID))
        }

        let operation = CKModifyRecordsOperation(
            recordsToSave: recordsToSave,
            recordIDsToDelete: recordIDsToDelete
        )
        operation.savePolicy = .allKeys
        operation.qualityOfService = .userInitiated

        operation.modifyRecordsResultBlock = { result in
            DispatchQueue.main.async {
                switch result {
                case .success:
                    call.resolve(["saved": recordsToSave.count, "deleted": recordIDsToDelete.count])
                case .failure(let error):
                    call.reject(error.localizedDescription)
                }
            }
        }

        target.database.add(operation)
    }

    // MARK: - fetchChanges

    @objc func fetchChanges(_ call: CAPPluginCall) {
        let tokenString = call.getString("changeToken")
        let previousToken = decodeToken(tokenString)

        var collectedRecords: [[String: Any]] = []
        var collectedDeletions: [String] = []
        var latestToken: CKServerChangeToken? = previousToken
        var retriedExpired = false
        var finished = false

        func finish(_ error: Error?) {
            guard !finished else { return }
            finished = true
            DispatchQueue.main.async {
                if let error = error {
                    call.reject(error.localizedDescription)
                    return
                }
                call.resolve([
                    "records": collectedRecords,
                    "deletedRecordNames": collectedDeletions,
                    "changeToken": self.encodeToken(latestToken) ?? "",
                ])
            }
        }

        /**
         * Eitt rundtur mot sona. CloudKit kan levere endringar i fleire
         * deler (moreComing = true), så vi kjører nye runder til alt er hentet.
         */
        func runRound(database: CKDatabase, zoneID: CKRecordZone.ID, token: CKServerChangeToken?) {
            let config = CKFetchRecordZoneChangesOperation.ZoneConfiguration()
            config.previousServerChangeToken = token
            let operation = CKFetchRecordZoneChangesOperation(
                recordZoneIDs: [zoneID],
                configurationsByRecordZoneID: [zoneID: config]
            )
            operation.qualityOfService = .userInitiated

            operation.recordChangedBlock = { record in
                var fields: [String: Any] = [:]
                if let kind = record["kind"] as? String { fields["kind"] = kind }
                if let data = record["data"] as? String { fields["data"] = data }
                if let updatedAt = record["updatedAt"] as? Double { fields["updatedAt"] = updatedAt }
                collectedRecords.append([
                    "recordType": record.recordType,
                    "recordName": record.recordID.recordName,
                    "fields": fields,
                ])
            }

            operation.recordWithIDWasDeletedBlock = { recordID, _ in
                collectedDeletions.append(recordID.recordName)
            }

            operation.recordZoneFetchCompletionBlock = { _, serverChangeToken, _, moreComing, error in
                if let error = error {
                    // Utløpt token: null still og start på nytt (berre éin gong).
                    if let ckError = error as? CKError,
                       ckError.code == .changeTokenExpired,
                       !retriedExpired, token != nil {
                        retriedExpired = true
                        latestToken = nil
                        runRound(database: database, zoneID: zoneID, token: nil)
                        return
                    }
                    finish(error)
                    return
                }
                if let serverChangeToken = serverChangeToken {
                    latestToken = serverChangeToken
                }
                if moreComing {
                    runRound(database: database, zoneID: zoneID, token: serverChangeToken)
                } else {
                    finish(nil)
                }
            }

            operation.fetchRecordZoneChangesCompletionBlock = { error in
                if let error = error {
                    // Aggregate partialFailure: CloudKit klarte ikkje å hente
                    // nokre element i batchen (t.d. rekkordar sletta medan),
                    // men rekkordblokene har allereie samla det som var
                    // hentbart, og sona-blokken styrar runden vidare
                    // (token/moreComing/retry mot utgått token). Skal ikkje
                    // feile heile synken på det – sona-blokken avgjer om det
                    // står bak ein verkeleg feil. Ellers ville vi forkasta
                    // pågåande runder ogvist feilmelding til brukaren.
                    if (error as? CKError)?.code == .partialFailure {
                        return
                    }
                    finish(error)
                }
            }

            database.add(operation)
        }

        Task { [weak self] in
            guard let self = self else { return }
            let target = await self.resolveSyncTarget()

            if !target.isParticipant {
                do {
                    try await self.ensureZone()
                } catch {
                    finish(error)
                    return
                }
            }
            runRound(database: target.database, zoneID: target.zoneID, token: previousToken)
        }
    }

    // MARK: - createShare

    @objc func createShare(_ call: CAPPluginCall) {
        Task { [weak self] in
            guard let self = self else { return }
            do {
                // Deltakarar kan ikkje opprette deling – berre eigaren kan.
                let sharedZones = try await self.container.sharedCloudDatabase.allRecordZones()
                if sharedZones.contains(where: { $0.zoneID.zoneName == Self.zoneName }) {
                    call.reject("Denne enheten har mottatt en deling – bare eieren kan opprette nye lenker")
                    return
                }

                try await self.ensureZone()

                // Sjekk om sona allereie har ein deling via zone.share-referansen.
                let existingZones = try await self.container.privateCloudDatabase.allRecordZones()
                if let existingZone = existingZones.first(where: { $0.zoneID == Self.ownerZoneID }),
                   let existingShareRef = existingZone.share,
                   let record = try? await self.container.privateCloudDatabase.record(for: existingShareRef.recordID),
                   let existingShare = record as? CKShare,
                   let url = existingShare.url {
                    call.resolve(["url": url.absoluteString])
                    return
                }

                // Ny zones-deling med readWrite-tilgang (tilgjengeleg for alle
                // med lenkja – heile familien kan redigere kjelleren).
                let newShare = CKShare(recordZoneID: Self.ownerZoneID)
                newShare[CKShare.SystemFieldKey.title] = "FjellVin-kjeller"
                newShare.publicPermission = .readWrite

                // CKShare-docs: «Use CKModifyRecordsOperation to save the share
                // to the server.»
                // VIKTIG: med atomically: false kaster modifyRecords IKKE feil ved
                // mislukka rekkordlagraing – den gjev i staden et PER-REKORD-
                // resultat i tuple-en («otherwise, the returned tuple includes any
                // individual record errors»). Tidlegare kode her droppa resultatet
                // (_ = ...) og trudde alt var OK sjølv om CloudKit avviste share-en.
                // No leser vi av per-rekord-resultatet direkte.
                let (saveResults, _) = try await self.container.privateCloudDatabase.modifyRecords(
                    saving: [newShare],
                    deleting: [],
                    savePolicy: .changedKeys,
                    atomically: false
                )

                // A) Per-rekord-resultatet: hvis CloudKit avviste share-en, er
                //    den sanne feilen her – ikke i et kastet unntak.
                var saveOutcomeNote = "ingen resultat for share-rekkorda"
                if let outcome = saveResults[newShare.recordID] {
                    switch outcome {
                    case .failure(let saveError):
                        call.reject("CloudKit avviste delingen av sona «fjellvin»: \(saveError.localizedDescription)")
                        return
                    case .success(let savedRecord):
                        // B) Server-objektet har som regel url etter lagring.
                        saveOutcomeNote = "lagra på serveren"
                        if let share = savedRecord as? CKShare,
                           let url = share.url?.absoluteString {
                            call.resolve(["url": url])
                            return
                        }
                        saveOutcomeNote = "lagra på serveren, men url var tom i responsen"
                    }
                }

                // C) Det lokale share-objektet.
                if let url = newShare.url?.absoluteString {
                    call.resolve(["url": url])
                    return
                }

                // D) zone.share-referansen (retry mot propagasjonsforsinkelse).
                if let url = try await self.shareURLFromZone(retries: 3) {
                    call.resolve(["url": url])
                    return
                }

                // E) Det faste zone-wide-recordnamnet — fang den faktiske feilen.
                var zoneWideNote = "funnet, men uten URL"
                do {
                    let rec = try await self.container.privateCloudDatabase.record(
                        for: CKRecord.ID(recordName: CKRecordNameZoneWideShare, zoneID: Self.ownerZoneID)
                    )
                    if let share = rec as? CKShare, let url = share.url?.absoluteString {
                        call.resolve(["url": url])
                        return
                    }
                } catch {
                    zoneWideNote = "feil: \(error.localizedDescription)"
                }

                // Diagnose: kva som finst på serveren?
                let zones = try await self.container.privateCloudDatabase.allRecordZones()
                let zone = zones.first(where: { $0.zoneID == Self.ownerZoneID })
                let zoneNames = zones.map { $0.zoneID.zoneName }.joined(separator: ", ")
                call.reject("CloudKit lagde delingen, men fant ingen URL. modifyRecords: \(saveOutcomeNote). Sonen «fjellvin» funnet: \(zone != nil), delingsreferanse: \(zone?.share != nil), zone-wide: \(zoneWideNote), soner: [\(zoneNames)]")
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /**
     * Hent delings-URL via zone.share-referansen i private database.
     * - Parameter retries: talet på forsøk (retry mot propagasjonsforsinkelse).
     */
    private func shareURLFromZone(retries: Int) async throws -> String? {
        var attemptsLeft = retries
        while attemptsLeft > 0 {
            let zones = try await container.privateCloudDatabase.allRecordZones()
            if let zone = zones.first(where: { $0.zoneID == Self.ownerZoneID }),
               let shareRef = zone.share,
               let rec = try? await container.privateCloudDatabase.record(for: shareRef.recordID),
               let share = rec as? CKShare,
               let url = share.url?.absoluteString {
                return url
            }
            attemptsLeft -= 1
            if attemptsLeft > 0 {
                try await Task.sleep(nanoseconds: 600_000_000)
            }
        }
        return nil
    }

    // MARK: - acceptShare

    @objc func acceptShare(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"), let url = URL(string: urlString) else {
            call.reject("Mangler gyldig delings-URL")
            return
        }

        var metadatas: [CKShare.Metadata] = []

        let metadataOperation = CKFetchShareMetadataOperation(shareURLs: [url])
        metadataOperation.qualityOfService = .userInitiated

        metadataOperation.perShareMetadataBlock = { _, metadata, _ in
            if let metadata = metadata {
                metadatas.append(metadata)
            }
        }

        metadataOperation.fetchShareMetadataCompletionBlock = { error in
            if let error = error {
                DispatchQueue.main.async { call.reject(error.localizedDescription) }
                return
            }
            guard !metadatas.isEmpty else {
                DispatchQueue.main.async { call.reject("Fant ingen deling på lenken") }
                return
            }

            let acceptOperation = CKAcceptSharesOperation(shareMetadatas: metadatas)
            acceptOperation.qualityOfService = .userInitiated
            acceptOperation.acceptSharesCompletionBlock = { acceptError in
                DispatchQueue.main.async {
                    if let acceptError = acceptError {
                        call.reject(acceptError.localizedDescription)
                    } else {
                        call.resolve(["ok": true])
                    }
                }
            }
            self.container.add(acceptOperation)
        }

        container.add(metadataOperation)
    }

    // MARK: - shareStatus

    @objc func shareStatus(_ call: CAPPluginCall) {
        Task { [weak self] in
            guard let self = self else { return }
            do {
                // Deltakar: speilsona finst i shared database.
                let sharedZones = try await self.container.sharedCloudDatabase.allRecordZones()
                if sharedZones.contains(where: { $0.zoneID.zoneName == Self.zoneName }) {
                    call.resolve(["shared": true, "role": "participant"])
                    return
                }

                // Eigar: sjekk om eiga sona har ein deling.
                // (zone.share er ein CKRecord.Reference – hent share-rekkorda for URL.)
                let privateZones = try await self.container.privateCloudDatabase.allRecordZones()
                if let zone = privateZones.first(where: { $0.zoneID.zoneName == Self.zoneName }),
                   let shareRef = zone.share {
                    var result: [String: Any] = ["shared": true, "role": "owner"]
                    if let record = try? await self.container.privateCloudDatabase.record(for: shareRef.recordID),
                       let share = record as? CKShare,
                       let url = share.url {
                        result["url"] = url.absoluteString
                    }
                    call.resolve(result)
                    return
                }

                call.resolve(["shared": false, "role": "none"])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // MARK: - Token-hjelparar

    private func encodeToken(_ token: CKServerChangeToken?) -> String? {
        guard let token = token else { return nil }
        guard let data = try? NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: false) else {
            return nil
        }
        return data.base64EncodedString()
    }

    private func decodeToken(_ string: String?) -> CKServerChangeToken? {
        guard let string = string, !string.isEmpty,
              let data = Data(base64Encoded: string) else { return nil }
        return try? NSKeyedUnarchiver.unarchivedObject(ofClass: CKServerChangeToken.self, from: data)
    }
}