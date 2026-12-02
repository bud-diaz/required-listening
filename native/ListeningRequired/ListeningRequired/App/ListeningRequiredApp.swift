import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

@main
@MainActor
struct ListeningRequiredApp: App {
    @StateObject private var store = AppStore()
    @StateObject private var accountStore: AccountStore
    @StateObject private var syncEngine: SyncEngine
    private let modelContainer: ModelContainer

    init() {
        let schema = Schema([
            SDFamily.self, SDFamilyMember.self, SDFamilyInvitation.self, SDChildProfile.self,
            SDDeviceMembership.self, SDSyncedChildSnapshot.self, SDOutboxMutation.self,
            SDDeviceModeState.self, SDPendingPairingChallenge.self,
            SDUnit.self, SDTrack.self, SDLesson.self, SDUnitOverviewAcknowledgement.self,
            SDExploredLesson.self, SDFinalProjectResponse.self, SDContentSeedState.self,
        ])
        let container: ModelContainer
        do {
            container = try ModelContainer(for: schema)
        } catch {
            fatalError("Failed to create ModelContainer: \(error)")
        }
        modelContainer = container
        let account = AccountStore(modelContext: container.mainContext)
        _accountStore = StateObject(wrappedValue: account)
        _syncEngine = StateObject(wrappedValue: SyncEngine(modelContext: container.mainContext, accountStore: account))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(accountStore)
                .environmentObject(syncEngine)
                .modelContainer(modelContainer)
                .preferredColorScheme(.light)
                .task {
                    CatalogSeeder.seedIfNeeded(modelContext: modelContainer.mainContext)
                    store.loadCatalog(CatalogMapper.buildCatalog(modelContext: modelContainer.mainContext))
                    await accountStore.restoreSessionOnLaunch()
                }
        }
    }
}
