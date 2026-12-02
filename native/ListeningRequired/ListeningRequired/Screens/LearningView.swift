import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct LearningView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    private var lesson: Lesson? { store.activeLesson }
    private var track: Track? {
        guard let lesson else { return nil }
        return store.catalog.track(id: lesson.trackID)
    }

    private var isDarkStage: Bool {
        store.selectedLearningStage == .listen
    }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Session", onBack: { dismiss() })
            LearningStepper(
                selected: store.selectedLearningStage,
                completed: store.completedStages,
                canSelect: store.canSelectLearningStage,
                onSelect: { store.selectedLearningStage = $0 }
            )

            if lesson != nil, track != nil {
                ScrollView {
                    stageContent
                        .padding(.horizontal, isDarkStage ? LRTheme.mainGutter : 6)
                        .padding(.top, isDarkStage ? 16 : 10)
                        .padding(.bottom, 18)
                }
                .background(isDarkStage ? LRTheme.asphalt : LRTheme.activityPaper)
                stageActions
            } else {
                LREmptyState(
                    title: "No lesson is mapped to this track",
                    explanation: "Playback options remain available, but unrelated lesson content is never substituted.",
                    actionTitle: "Done",
                    action: { dismiss() }
                )
                .frame(maxHeight: .infinity)
                .background(LRTheme.warmPaper)
            }
        }
        .background((isDarkStage ? LRTheme.asphalt : LRTheme.activityPaper).ignoresSafeArea())
        .preferredColorScheme(.light)
    }

    @ViewBuilder
    private var stageContent: some View {
        switch store.selectedLearningStage {
        case .read:
            learningPanel(
                eyebrow: "Liner Notes",
                title: "Before You Listen",
                body: lesson?.read ?? ""
            )
        case .listen:
            listenStage
        case .notice:
            learningPanel(
                eyebrow: "Listen Closer",
                title: "What Do You Notice?",
                body: lesson?.notice ?? ""
            )
        case .talk:
            learningPanel(
                eyebrow: "Talk About It",
                title: "Make a Connection",
                body: lesson?.talk ?? ""
            )
        case .crate:
            crateStage
        }
    }

    private var listenStage: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let lesson, let track {
                RecordSleeveHero(identity: lesson.id, motif: .flow)
                Text("LISTENING SESSION")
                    .font(.caption.bold())
                    .foregroundStyle(LRTheme.inverseMuted)
                Text(lesson.title.uppercased())
                    .lrDisplay(size: 38, relativeTo: .largeTitle, color: LRTheme.lightInk, tracking: -0.6)
                    .lineSpacing(-7)
                    .accessibilityAddTraits(.isHeader)
                Text("\(track.title) · \(track.artistName)")
                    .font(.headline)
                    .foregroundStyle(LRTheme.lightInk)
                Text("Listen together after a caregiver has reviewed the exact recording. The learning flow remains useful without audio.")
                    .font(.system(size: 15))
                    .foregroundStyle(LRTheme.inverseMuted)
                    .fixedSize(horizontal: false, vertical: true)
                ProviderWarning(track: track)
            }
        }
    }

    private func learningPanel(eyebrow: String, title: String, body: String) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(eyebrow.uppercased())
                .font(.caption.bold())
                .foregroundStyle(LRTheme.ink)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(LRTheme.signalYellow)
                .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
            Text(title.uppercased())
                .lrDisplay(size: 31, relativeTo: .title, color: LRTheme.ink, tracking: -0.5)
                .lineSpacing(-5)
                .accessibilityAddTraits(.isHeader)
            Text(body)
                .font(.system(size: 15))
                .lineSpacing(5)
                .foregroundStyle(LRTheme.ink)
                .fixedSize(horizontal: false, vertical: true)
            Divider().overlay(LRTheme.divider)
            HStack(alignment: .top, spacing: 9) {
                Image(systemName: "person.2.fill")
                    .foregroundStyle(LRTheme.warningInk)
                Text("Caregivers should preview the exact provider result before playing. Completing this step records only an educational acknowledgment, not proof of listening.")
                    .font(.system(size: 13))
                    .foregroundStyle(LRTheme.secondaryInk)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, minHeight: 350, alignment: .topLeading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var crateStage: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Spacer()
                ZStack {
                    Circle().fill(LRTheme.deepBlack).frame(width: 132, height: 132)
                    ForEach(1..<5, id: \.self) { index in
                        Circle().stroke(LRTheme.darkDivider, lineWidth: 0.75).frame(width: CGFloat(132 - index * 18), height: CGFloat(132 - index * 18))
                    }
                    Circle().fill(LRTheme.signalYellow).frame(width: 36, height: 36)
                    Image(systemName: "shippingbox.fill")
                        .font(.headline)
                }
                .accessibilityHidden(true)
                Spacer()
            }
            Text("MAKE IT YOURS")
                .lrDisplay(size: 31, relativeTo: .title, tracking: -0.5)
                .accessibilityAddTraits(.isHeader)
            Text("Finish this session after your family has shared one observation, question, or connection. This acknowledgment does not save a reflection or add a track to a collection.")
                .font(.system(size: 15))
                .lineSpacing(5)
                .foregroundStyle(LRTheme.secondaryInk)
        }
        .padding(20)
        .frame(maxWidth: .infinity, minHeight: 390, alignment: .topLeading)
        .background(LRTheme.activityPaper)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    @ViewBuilder
    private var stageActions: some View {
        if let track {
            VStack(spacing: 9) {
                Divider().overlay(isDarkStage ? LRTheme.darkDivider : LRTheme.divider)
                if store.selectedLearningStage == .listen {
                    LRPillButton(
                        title: "Open playback options",
                        systemImage: "arrow.up.right.square",
                        style: .light
                    ) {
                        dismiss()
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                            store.openPlayer(for: track)
                        }
                    }
                }
                LRPillButton(
                    title: actionTitle,
                    systemImage: store.selectedLearningStage == .crate ? "checkmark" : "arrow.right",
                    style: .primary
                ) {
                    completeCurrentStage()
                }
            }
            .padding(.horizontal, LRTheme.mainGutter)
            .padding(.top, 8)
            .padding(.bottom, 10)
            .background(isDarkStage ? LRTheme.asphalt : LRTheme.activityPaper)
        }
    }

    private var actionTitle: String {
        switch store.selectedLearningStage {
        case .read: "Continue"
        case .listen: "Mark listen complete"
        case .notice, .talk: "Next"
        case .crate: "Finish session"
        }
    }

    private func completeCurrentStage() {
        let stage = store.selectedLearningStage
        store.complete(stage)
        if stage == .crate {
            dismiss()
        }
    }
}
