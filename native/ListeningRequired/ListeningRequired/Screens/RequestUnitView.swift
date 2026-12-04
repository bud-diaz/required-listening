import SwiftUI
#if canImport(ListeningRequiredCore)
import ListeningRequiredCore
#endif

/// "Suggest an artist or unit" — full parity with Expo's `src/app/request-unit.tsx`, submitted via
/// the real `submit_unit_request` RPC through `UnitRequestService`.
struct RequestUnitView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss

    @State private var requestType: UnitRequestType = .artist
    @State private var subject = ""
    @State private var why = ""
    @State private var mustHear = ""
    @State private var listenerAge: ListenerAgeBracket?
    @State private var lane: ListeningLane?
    @State private var contactName = ""
    @State private var contactEmail = ""

    @State private var errorMessage: String?
    @State private var sending = false
    @State private var sent = false

    var body: some View {
        VStack(spacing: 0) {
            LRDetailHeader(backLabel: "Browse", onBack: { dismiss() })
            ScrollView {
                if sent {
                    confirmation
                } else {
                    form
                }
            }
            .background(LRTheme.warmPaper)
        }
        .background(LRTheme.signalYellow.ignoresSafeArea())
        .navigationBarHidden(true)
        .onAppear { if lane == nil { lane = store.lane } }
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 6) {
                Text("SUGGEST AN ARTIST").lrScreenTitle()
                Text("Who should the next unit be about? This form sends only what you type here to the Required Listening team. Nothing else from your family's data is included.")
                    .font(.system(size: 13))
                    .foregroundStyle(LRTheme.secondaryInk)
            }

            field(label: "What kind of request?") {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(UnitRequestType.allCases, id: \.self) { option in
                            FilterChip(label: option.label, selected: requestType == option) { requestType = option }
                        }
                    }
                }
            }

            field(label: requestType == .artist ? "Artist" : "Artist or topic", required: true) {
                TextField(subjectPlaceholder, text: $subject)
                    .lrFieldStyle()
                    .onChange(of: subject) { _, newValue in
                        if newValue.count > UnitRequestLimits.subject { subject = String(newValue.prefix(UnitRequestLimits.subject)) }
                    }
            }

            field(label: "Why should families hear it?", hint: "What makes it a banger worth passing down?") {
                TextEditor(text: $why)
                    .lrEditorStyle(minHeight: 100)
                    .onChange(of: why) { _, newValue in
                        if newValue.count > UnitRequestLimits.why { why = String(newValue.prefix(UnitRequestLimits.why)) }
                    }
            }

            field(label: "Must-hear tracks or albums", hint: "Up to a few starting points.") {
                TextEditor(text: $mustHear)
                    .lrEditorStyle(minHeight: 70)
                    .onChange(of: mustHear) { _, newValue in
                        if newValue.count > UnitRequestLimits.mustHear { mustHear = String(newValue.prefix(UnitRequestLimits.mustHear)) }
                    }
            }

            field(label: "Who's listening?", hint: "Helps us pitch the unit for the right ages.") {
                VStack(alignment: .leading, spacing: 10) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(ListenerAgeBracket.allCases, id: \.self) { option in
                                FilterChip(label: option.label, selected: listenerAge == option) {
                                    listenerAge = listenerAge == option ? nil : option
                                }
                            }
                        }
                    }
                    Text("Listening lane").font(.system(size: 13, weight: .bold)).foregroundStyle(LRTheme.ink)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(ListeningLane.allCases, id: \.self) { option in
                                FilterChip(label: option.rawValue.capitalized, selected: lane == option) {
                                    lane = lane == option ? nil : option
                                }
                            }
                        }
                    }
                }
            }

            field(label: "Your name and email (optional)", hint: "Only used if we need to follow up about this request.") {
                VStack(spacing: 10) {
                    TextField("First name", text: $contactName)
                        .lrFieldStyle()
                        .onChange(of: contactName) { _, newValue in
                            if newValue.count > UnitRequestLimits.contactName { contactName = String(newValue.prefix(UnitRequestLimits.contactName)) }
                        }
                    TextField("you@example.com", text: $contactEmail)
                        .lrFieldStyle()
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .onChange(of: contactEmail) { _, newValue in
                            if newValue.count > UnitRequestLimits.contactEmail { contactEmail = String(newValue.prefix(UnitRequestLimits.contactEmail)) }
                        }
                }
            }

            if let errorMessage {
                Text(errorMessage)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LRTheme.errorInk)
            }

            LRPillButton(title: sending ? "Sending…" : "Send request", enabled: !sending) {
                submit()
            }
        }
        .padding(LRTheme.mainGutter)
    }

    private var confirmation: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("REQUEST RECEIVED").lrScreenTitle()
            Text("Thanks! “\(subject.trimmingCharacters(in: .whitespacesAndNewlines))” is on the list for the Required Listening team to consider.")
                .font(.system(size: 15, weight: .semibold))
            Text("We read every request. New units arrive as Lesson Packs.")
                .font(.system(size: 13))
                .foregroundStyle(LRTheme.secondaryInk)
            LRPillButton(title: "Back to Browse") { dismiss() }
            LRPillButton(title: "Suggest another", style: .outline) { reset() }
        }
        .padding(LRTheme.mainGutter)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var subjectPlaceholder: String {
        switch requestType {
        case .artist: "e.g. Missy Elliott"
        case .album: "e.g. The Miseducation of Lauryn Hill"
        case .genreEra: "e.g. 70s Philly soul"
        case .theme: "e.g. Songs about cities"
        case .other: "Tell us what you have in mind"
        }
    }

    @ViewBuilder
    private func field(label: String, hint: String? = nil, required: Bool = false, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text((required ? "\(label) *" : label).uppercased())
                    .font(.caption.bold())
                    .foregroundStyle(LRTheme.ink)
                if let hint {
                    Text(hint).font(.caption).foregroundStyle(LRTheme.secondaryInk)
                }
            }
            content()
        }
    }

    private func submit() {
        switch validateUnitRequest(
            requestType: requestType,
            subject: subject,
            why: why,
            mustHear: mustHear,
            listenerAge: listenerAge,
            lane: lane,
            contactName: contactName,
            contactEmail: contactEmail
        ) {
        case .failure(let error):
            errorMessage = error.message
        case .success(let draft):
            errorMessage = nil
            sending = true
            Task {
                do {
                    try await UnitRequestService().submit(draft)
                    await MainActor.run {
                        sending = false
                        sent = true
                    }
                } catch {
                    await MainActor.run {
                        sending = false
                        errorMessage = classifyUnitRequestError(error).copy
                    }
                }
            }
        }
    }

    private func reset() {
        requestType = .artist
        subject = ""
        why = ""
        mustHear = ""
        listenerAge = nil
        lane = store.lane
        contactName = ""
        contactEmail = ""
        errorMessage = nil
        sent = false
    }
}

private extension View {
    func lrFieldStyle() -> some View {
        self
            .padding(.horizontal, 14)
            .frame(minHeight: LRTheme.minimumTarget)
            .background(LRTheme.activityPaper)
            .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: 9).stroke(LRTheme.divider, lineWidth: 1) }
    }

    func lrEditorStyle(minHeight: CGFloat) -> some View {
        self
            .frame(minHeight: minHeight)
            .padding(8)
            .background(LRTheme.activityPaper)
            .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
            .overlay { RoundedRectangle(cornerRadius: 9).stroke(LRTheme.divider, lineWidth: 1) }
    }
}
