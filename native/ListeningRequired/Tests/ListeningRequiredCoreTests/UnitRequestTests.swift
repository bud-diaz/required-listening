import Testing
@testable import ListeningRequiredCore

@Test("A blank subject is rejected")
func testEmptySubjectFails() {
    let result = validateUnitRequest(
        requestType: .artist, subject: "   ", why: "", mustHear: "",
        listenerAge: nil, lane: nil, contactName: "", contactEmail: ""
    )
    switch result {
    case .failure(let error): #expect(error == .emptySubject)
    case .success: Issue.record("expected failure")
    }
}

@Test("Fields are trimmed and blank optionals become nil")
func testTrimsAndSucceeds() {
    let result = validateUnitRequest(
        requestType: .artist, subject: "  Missy Elliott  ", why: "", mustHear: "",
        listenerAge: .sixToNine, lane: .guided, contactName: "", contactEmail: ""
    )
    switch result {
    case .success(let draft):
        #expect(draft.subject == "Missy Elliott")
        #expect(draft.why == nil)
        #expect(draft.listenerAge == .sixToNine)
    case .failure: Issue.record("expected success")
    }
}

@Test("A malformed contact email is rejected")
func testInvalidEmailFails() {
    let result = validateUnitRequest(
        requestType: .artist, subject: "Subject", why: "", mustHear: "",
        listenerAge: nil, lane: nil, contactName: "", contactEmail: "not-an-email"
    )
    switch result {
    case .failure(let error): #expect(error == .invalidContactEmail)
    case .success: Issue.record("expected failure")
    }
}

@Test("Server error strings map to the matching failure category")
func testClassifyErrorSubstrings() {
    #expect(classifyUnitRequestError(SupabaseError(kind: .network, message: "unit-requests-disabled")) == .disabled)
    #expect(classifyUnitRequestError(SupabaseError(kind: .network, message: "rate-limited")) == .rateLimited)
    #expect(classifyUnitRequestError(SupabaseError(kind: .network, message: "invalid unit request")) == .invalid)
    #expect(classifyUnitRequestError(SupabaseError(kind: .network, message: "something else")) == .network)
}
