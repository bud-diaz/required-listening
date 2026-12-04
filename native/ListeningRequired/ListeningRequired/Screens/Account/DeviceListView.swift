import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Caregiver device roster for a family: list + revoke. Mirrors the device-management portion of
/// `src/services/connected-family-backend.ts`'s `listDeviceMemberships`/`revokeDeviceMembership`.
struct DeviceListView: View {
    let familyID: String
    let onBack: () -> Void

    @EnvironmentObject private var accountStore: AccountStore
    private let pairingService = PairingService()

    @State private var memberships: [DeviceMembershipDTO] = []
    @State private var isLoading = true
    @State private var errorMessage: String?

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: onBack)
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("DEVICES").lrScreenTitle()

                    if isLoading {
                        ProgressView()
                    } else if memberships.isEmpty {
                        LREmptyState(title: "No devices yet", explanation: "Invite a device from a child's profile to connect it to this family.")
                    } else {
                        ForEach(memberships, id: \.id) { membership in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(membership.deviceLabel).font(.headline)
                                    Text(membership.status.uppercased())
                                        .font(.caption)
                                        .foregroundStyle(membership.status == "active" ? LRTheme.secondaryInk : LRTheme.warningInk)
                                }
                                Spacer()
                                if membership.status == "active" {
                                    Button("Revoke") {
                                        Task { await revoke(membership) }
                                    }
                                    .font(.footnote.bold())
                                    .foregroundStyle(LRTheme.warningInk)
                                }
                            }
                            .padding(.vertical, 8)
                        }
                    }

                    if let errorMessage {
                        Text(errorMessage).font(.footnote).foregroundStyle(LRTheme.warningInk)
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
        .task { await load() }
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let token = await accountStore.validAccessToken()
            memberships = try await pairingService.listDeviceMemberships(familyID: familyID, accessToken: token)
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func revoke(_ membership: DeviceMembershipDTO) async {
        do {
            let token = await accountStore.validAccessToken()
            try await pairingService.revokeDeviceMembership(membershipID: membership.id, accessToken: token)
            await load()
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
