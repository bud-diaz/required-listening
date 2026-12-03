import SwiftUI
import SwiftData
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// Browse → Packs → a single pack's units. Installing a unit inserts it as a real `SDUnit` (see
/// `PackCatalog.installUnit`), so it shows up in Home's "Your Curriculum" immediately — the same
/// `@Query` that lists built-in units lists installed ones too, no separate code path.
struct PackDetailView: View {
    let pack: LessonPack

    @Environment(\.dismiss) private var dismiss
    @Environment(\.modelContext) private var modelContext
    @Query(sort: \SDUnit.number) private var installedUnits: [SDUnit]

    private var units: [PackUnitSummary] {
        PackCatalog.unitSummaries(for: pack.id)
    }

    private func isInstalled(_ unit: PackUnitSummary) -> Bool {
        installedUnits.contains { $0.id == unit.id }
    }

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Browse", onBack: { dismiss() })
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(pack.title.uppercased()).lrScreenTitle()
                        Text(pack.theme)
                            .font(.subheadline.bold())
                            .foregroundStyle(LRTheme.secondaryInk)
                        Text(pack.summary)
                            .font(.system(size: 14))
                            .foregroundStyle(LRTheme.secondaryInk)
                    }

                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(units) { unit in
                            unitRow(unit)
                            if unit.id != units.last?.id {
                                Divider().overlay(LRTheme.divider).padding(.leading, 70)
                            }
                        }
                    }
                    .background(LRTheme.activityPaper)
                    .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: 11).stroke(LRTheme.divider) }
                }
                .padding(LRTheme.mainGutter)
            }
        }
        .background(LRTheme.warmPaper)
    }

    private func unitRow(_ unit: PackUnitSummary) -> some View {
        let installed = isInstalled(unit)
        return HStack(spacing: 12) {
            ZStack {
                Circle().fill(installed ? LRTheme.signalYellow : LRTheme.divider).frame(width: 44, height: 44)
                Text(unit.monogram).font(.caption.bold()).foregroundStyle(LRTheme.ink)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(unit.title).font(.system(size: 15, weight: .bold)).foregroundStyle(LRTheme.ink)
                Text(unit.summary)
                    .font(.caption)
                    .foregroundStyle(LRTheme.secondaryInk)
                    .lineLimit(2)
            }
            Spacer(minLength: 8)
            Button {
                guard !installed else { return }
                PackCatalog.installUnit(unitID: unit.id, fromPack: pack.id, into: modelContext)
            } label: {
                Text(installed ? "Installed" : "Install")
                    .font(.system(size: 12, weight: .bold))
                    .padding(.horizontal, 12)
                    .frame(minHeight: LRTheme.minimumTarget)
                    .background(installed ? Color.clear : LRTheme.signalYellow)
                    .clipShape(Capsule())
                    .overlay {
                        if installed { Capsule().stroke(LRTheme.divider, lineWidth: 1) }
                    }
            }
            .buttonStyle(.plain)
            .disabled(installed)
        }
        .padding(14)
        .frame(minHeight: 60)
    }
}
