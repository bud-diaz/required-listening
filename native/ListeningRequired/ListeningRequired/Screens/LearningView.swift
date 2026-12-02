import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

struct LearningView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    private var lesson: Lesson? { store.activeLesson }
    private var track: Track? {
        guard let lesson else { return store.currentTrack }
        return store.catalog.track(id: lesson.trackID)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 14) {
                    previewBanner
                    if let track {
                        HStack(spacing: 12) {
                            AbstractArtwork(monogram: track.monogram, variant: 0, cornerRadius: 7)
                                .frame(width: 64, height: 64)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(track.title).font(.headline.bold())
                                Text(track.artistName).font(.subheadline)
                            }
                            Spacer()
                            Button {
                                store.openPlayer(for: track)
                            } label: {
                                Image(systemName: "play.circle.fill")
                                    .font(.largeTitle)
                            }
                            .foregroundStyle(LRTheme.asphalt)
                            .accessibilityLabel("Open playback options")
                        }
                        .padding(10)
                        .background(.white.opacity(0.6))
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                    }

                    ForEach(Array(LearningStage.allCases.enumerated()), id: \.element.id) { index, stage in
                        learningStage(stage, number: index + 1)
                    }
                }
                .padding(LRTheme.horizontalPadding)
            }
            .background(LRTheme.warmPaper)
            .navigationTitle("Listen & Learn")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.large])
    }

    private var previewBanner: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "person.2.fill")
                .font(.title2)
            VStack(alignment: .leading, spacing: 4) {
                Text("Caregiver Preview")
                    .font(.headline.bold())
                Text("You’re viewing the full lesson. Preview the exact provider result before playing it together.")
                    .font(.caption)
            }
            Spacer()
            Image(systemName: "info.circle")
        }
        .padding(14)
        .background(LRTheme.signalYellow.opacity(0.22))
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .accessibilityElement(children: .combine)
    }

    private func learningStage(_ stage: LearningStage, number: Int) -> some View {
        let selected = store.selectedLearningStage == stage
        let complete = store.completedStages.contains(stage)

        return VStack(alignment: .leading, spacing: 0) {
            Button {
                store.selectedLearningStage = stage
            } label: {
                HStack(spacing: 12) {
                    Text("\(number)")
                        .font(.headline.bold())
                        .foregroundStyle(stage == .read || stage == .notice ? LRTheme.ink : LRTheme.warmPaper)
                        .frame(width: 34, height: 34)
                        .background(stageColor(stage))
                        .clipShape(Circle())
                    Label(stage.title, systemImage: stage.systemImage)
                        .font(.headline.bold())
                    Spacer()
                    Image(systemName: complete ? "checkmark.circle.fill" : selected ? "chevron.up" : "chevron.right")
                        .foregroundStyle(complete ? LRTheme.roadGreen : LRTheme.ink)
                }
                .foregroundStyle(LRTheme.ink)
                .padding(14)
            }
            .buttonStyle(.plain)

            if selected {
                VStack(alignment: .leading, spacing: 12) {
                    Text(stageBody(stage))
                        .font(.body)
                    if stage == .listen, let track {
                        Button {
                            store.openPlayer(for: track)
                        } label: {
                            Label("Open playback options", systemImage: "arrow.up.right.square")
                                .font(.headline.bold())
                                .frame(maxWidth: .infinity, minHeight: 46)
                                .foregroundStyle(LRTheme.warmPaper)
                                .background(LRTheme.informationBlue)
                                .clipShape(RoundedRectangle(cornerRadius: 9))
                        }
                    }
                    if !complete {
                        Button("Mark \(stage.title) complete") {
                            store.complete(stage)
                        }
                        .font(.headline.bold())
                        .foregroundStyle(LRTheme.ink)
                        .frame(maxWidth: .infinity, minHeight: 46)
                        .background(LRTheme.signalYellow)
                        .clipShape(RoundedRectangle(cornerRadius: 9))
                    }
                }
                .padding(.horizontal, 14)
                .padding(.bottom, 14)
            }
        }
        .background(selected ? stageColor(stage).opacity(0.12) : .white.opacity(0.62))
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay { RoundedRectangle(cornerRadius: 10).stroke(selected ? stageColor(stage) : LRTheme.concrete, lineWidth: selected ? 2 : 1) }
    }

    private func stageBody(_ stage: LearningStage) -> String {
        guard let lesson else { return "This learning stage is not available for the selected track." }
        return switch stage {
        case .read: lesson.read
        case .listen: "Play the selection together when your caregiver has previewed the exact recording. The lesson remains useful without audio."
        case .notice: lesson.notice
        case .talk: lesson.talk
        case .crate: "Save one observation, question, or connection you want your family to revisit later."
        }
    }

    private func stageColor(_ stage: LearningStage) -> Color {
        switch stage {
        case .read: LRTheme.signalYellow
        case .listen: LRTheme.informationBlue
        case .notice: LRTheme.warningOrange
        case .talk: LRTheme.roadGreen
        case .crate: LRTheme.stopRed
        }
    }
}
