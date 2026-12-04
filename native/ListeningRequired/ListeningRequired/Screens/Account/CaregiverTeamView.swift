import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Minimum-viable multi-caregiver roster: list, invite (owner-only), accept/decline pending
/// invitations, remove/transfer/leave as confirm-alert row actions. Mirrors the data in
/// `src/app/caregiver/team.tsx` without its fuller UX (no invitation-expiry display, no audit
/// trail) — intentionally small per the native port plan's scope decision.
struct CaregiverTeamView: View {
    let onBack: () -> Void

    @EnvironmentObject private var accountStore: AccountStore
    private let familyService = FamilyService()

    @State private var caregivers: [FamilyService.FamilyCaregiverDTO] = []
    @State private var pendingInvitations: [FamilyService.FamilyInvitationDTO] = []
    @State private var inviteEmail = ""
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var confirmingRemoval: FamilyService.FamilyCaregiverDTO?
    @State private var confirmingTransfer: FamilyService.FamilyCaregiverDTO?
    @State private var confirmingLeave = false

    private var isOwner: Bool {
        caregivers.first { $0.authUserId == accountStore.currentUserID }?.role == "owner"
    }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: onBack)
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text("FAMILY TEAM").lrScreenTitle()

                    if isLoading {
                        ProgressView()
                    } else {
                        if !pendingInvitations.isEmpty {
                            pendingInvitationsBanner
                        }

                        VStack(alignment: .leading, spacing: 12) {
                            ForEach(caregivers, id: \.authUserId) { caregiver in
                                caregiverRow(caregiver)
                            }
                        }

                        if isOwner {
                            Divider()
                            VStack(alignment: .leading, spacing: 10) {
                                Text("Invite a caregiver").font(.subheadline.bold())
                                TextField("email@example.com", text: $inviteEmail)
                                    .textContentType(.emailAddress)
                                    .keyboardType(.emailAddress)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .padding(14)
                                    .background(LRTheme.activityPaper)
                                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                                LRPillButton(title: "Send invite", enabled: !inviteEmail.isEmpty) {
                                    Task { await invite() }
                                }
                            }
                        } else {
                            LRPillButton(title: "Leave family", style: .outline) {
                                confirmingLeave = true
                            }
                        }

                        if let errorMessage {
                            Text(errorMessage).font(.footnote).foregroundStyle(LRTheme.warningInk)
                        }
                    }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
        .task { await load() }
        .alert(
            "Remove this caregiver?",
            isPresented: Binding(get: { confirmingRemoval != nil }, set: { if !$0 { confirmingRemoval = nil } }),
            presenting: confirmingRemoval
        ) { caregiver in
            Button("Remove", role: .destructive) { Task { await remove(caregiver) } }
            Button("Cancel", role: .cancel) { confirmingRemoval = nil }
        } message: { caregiver in
            Text(caregiver.email)
        }
        .alert(
            "Transfer ownership to this caregiver?",
            isPresented: Binding(get: { confirmingTransfer != nil }, set: { if !$0 { confirmingTransfer = nil } }),
            presenting: confirmingTransfer
        ) { caregiver in
            Button("Transfer", role: .destructive) { Task { await transfer(caregiver) } }
            Button("Cancel", role: .cancel) { confirmingTransfer = nil }
        } message: { caregiver in
            Text(caregiver.email)
        }
        .alert("Leave this family?", isPresented: $confirmingLeave) {
            Button("Leave", role: .destructive) { Task { await leave() } }
            Button("Cancel", role: .cancel) {}
        }
    }

    private var pendingInvitationsBanner: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(pendingInvitations, id: \.id) { invitation in
                HStack {
                    Text("Invited to join a family").font(.subheadline)
                    Spacer()
                    Button("Accept") { Task { await accept(invitation) } }
                        .font(.footnote.bold())
                }
            }
        }
        .padding(12)
        .background(LRTheme.selectedTint)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    private func caregiverRow(_ caregiver: FamilyService.FamilyCaregiverDTO) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(caregiver.email).font(.headline)
                Text(caregiver.role.uppercased()).font(.caption).foregroundStyle(LRTheme.secondaryInk)
            }
            Spacer()
            if isOwner, caregiver.authUserId != accountStore.currentUserID {
                Menu {
                    Button("Transfer ownership") { confirmingTransfer = caregiver }
                    Button("Remove", role: .destructive) { confirmingRemoval = caregiver }
                } label: {
                    Image(systemName: "ellipsis.circle").font(.title3)
                }
            }
        }
        .padding(.vertical, 6)
    }

    private func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let token = await accountStore.validAccessToken()
            caregivers = try await familyService.listFamilyCaregivers(accessToken: token)
            pendingInvitations = try await familyService.myPendingInvitations(accessToken: token)
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func invite() async {
        do {
            let token = await accountStore.validAccessToken()
            _ = try await familyService.inviteCaregiver(email: inviteEmail, accessToken: token)
            inviteEmail = ""
            await load()
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func accept(_ invitation: FamilyService.FamilyInvitationDTO) async {
        do {
            let token = await accountStore.validAccessToken()
            _ = try await familyService.acceptInvitation(invitationID: invitation.id, accessToken: token)
            await load()
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func remove(_ caregiver: FamilyService.FamilyCaregiverDTO) async {
        confirmingRemoval = nil
        do {
            let token = await accountStore.validAccessToken()
            try await familyService.removeCaregiver(authUserID: caregiver.authUserId, accessToken: token)
            await load()
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func transfer(_ caregiver: FamilyService.FamilyCaregiverDTO) async {
        confirmingTransfer = nil
        do {
            let token = await accountStore.validAccessToken()
            try await familyService.transferFamilyOwnership(newOwnerAuthUserID: caregiver.authUserId, accessToken: token)
            await load()
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func leave() async {
        do {
            let token = await accountStore.validAccessToken()
            try await familyService.leaveFamily(accessToken: token)
        } catch let error as SupabaseError {
            errorMessage = error.message
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
