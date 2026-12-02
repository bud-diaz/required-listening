import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Caregiver "invite a device" flow: generate a code, poll until a device claims it, verify the
/// confirmation phrase out-of-band, then approve. Mirrors `src/app/connect/pair.tsx`.
struct InviteDeviceView: View {
    let childID: String
    let onBack: () -> Void

    @EnvironmentObject private var accountStore: AccountStore
    private let pairingService = PairingService()

    private enum Phase {
        case creating
        case waitingForClaim(PairingService.CreatedChallenge)
        case readyToApprove(PairingService.CreatedChallenge, confirmationPhrase: String)
        case approved
        case failed(String)
    }

    @State private var phase: Phase = .creating
    @State private var deviceLabel = "New device"
    @State private var pollTask: Task<Void, Never>?

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Back", onBack: { pollTask?.cancel(); onBack() })
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text("INVITE A DEVICE").lrScreenTitle()
                    content
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
        .task { await createChallenge() }
        .onDisappear { pollTask?.cancel() }
    }

    @ViewBuilder
    private var content: some View {
        switch phase {
        case .creating:
            ProgressView("Generating code…")

        case .waitingForClaim(let challenge):
            VStack(alignment: .leading, spacing: 16) {
                Text("On the other device, choose \"I have a code\" and enter:")
                    .font(.subheadline)
                    .foregroundStyle(LRTheme.secondaryInk)
                Text(challenge.code)
                    .font(.system(size: 42, weight: .black, design: .monospaced))
                    .tracking(4)
                Text("Expires \(challenge.expiresAt.formatted(date: .omitted, time: .shortened))")
                    .font(.footnote)
                    .foregroundStyle(LRTheme.secondaryInk)
                ProgressView("Waiting for that device…")
            }

        case .readyToApprove(_, let confirmationPhrase):
            VStack(alignment: .leading, spacing: 16) {
                Text("A device entered the code. Read this phrase out loud and confirm it matches what's shown on the other device before approving:")
                    .font(.subheadline)
                    .foregroundStyle(LRTheme.secondaryInk)
                Text(confirmationPhrase.uppercased())
                    .font(.system(size: 24, weight: .black))
                TextField("Device name", text: $deviceLabel)
                    .padding(14)
                    .background(LRTheme.activityPaper)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                LRPillButton(title: "Approve this device") {
                    Task { await approve() }
                }
            }

        case .approved:
            LREmptyState(title: "Device approved", explanation: "That device is now connected to your family.")

        case .failed(let message):
            VStack(alignment: .leading, spacing: 12) {
                Text(message).foregroundStyle(LRTheme.warningInk)
                LRPillButton(title: "Try again", style: .outline) {
                    Task { await createChallenge() }
                }
            }
        }
    }

    private func createChallenge() async {
        phase = .creating
        do {
            let token = await accountStore.validAccessToken()
            let challenge = try await pairingService.createPairingChallenge(childID: childID, accessToken: token)
            phase = .waitingForClaim(challenge)
            startPolling(challenge: challenge)
        } catch let error as SupabaseError {
            phase = .failed(error.message)
        } catch {
            phase = .failed(error.localizedDescription)
        }
    }

    private func startPolling(challenge: PairingService.CreatedChallenge) {
        pollTask?.cancel()
        pollTask = Task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 2_500_000_000)
                if Task.isCancelled { return }
                let token = await accountStore.validAccessToken()
                guard let status = try? await pairingService.getPairingChallengeStatus(challengeID: challenge.id, accessToken: token) else {
                    continue
                }
                if status.status == "claimed" {
                    phase = .readyToApprove(challenge, confirmationPhrase: status.confirmationPhrase)
                    return
                }
                if status.status == "expired" || status.status == "rejected" || status.status == "cancelled" {
                    phase = .failed("That code expired. Generate a new one.")
                    return
                }
            }
        }
    }

    private func approve() async {
        guard case .readyToApprove(let challenge, _) = phase else { return }
        do {
            let token = await accountStore.validAccessToken()
            _ = try await pairingService.approvePairingChallenge(challengeID: challenge.id, deviceLabel: deviceLabel, accessToken: token)
            phase = .approved
        } catch let error as SupabaseError {
            phase = .failed(error.message)
        } catch {
            phase = .failed(error.localizedDescription)
        }
    }
}
