import Foundation

/// What a family can ask for. Mirrors the check constraint in
/// `supabase/migrations/0011_unit_requests.sql` and `src/domain/unit-requests.ts`'s `REQUEST_TYPES`.
public enum UnitRequestType: String, CaseIterable, Codable, Sendable {
    case artist
    case album
    case genreEra = "genre-era"
    case theme
    case other

    public var label: String {
        switch self {
        case .artist: "Artist"
        case .album: "Album"
        case .genreEra: "Genre or era"
        case .theme: "Theme"
        case .other: "Something else"
        }
    }
}

/// Mirrors `LISTENER_AGES` in `src/domain/unit-requests.ts`.
public enum ListenerAgeBracket: String, CaseIterable, Codable, Sendable {
    case under6 = "under-6"
    case sixToNine = "6-9"
    case tenToTwelve = "10-12"
    case thirteenToFifteen = "13-15"
    case sixteenPlus = "16-plus"
    case mixed

    public var label: String {
        switch self {
        case .under6: "Under 6"
        case .sixToNine: "6–9"
        case .tenToTwelve: "10–12"
        case .thirteenToFifteen: "13–15"
        case .sixteenPlus: "16+"
        case .mixed: "Mixed ages"
        }
    }
}

/// Mirrors `UNIT_REQUEST_LIMITS` in `src/domain/unit-requests.ts`.
public enum UnitRequestLimits {
    public static let subject = 120
    public static let why = 1000
    public static let mustHear = 500
    public static let contactName = 80
    public static let contactEmail = 254
}

public struct UnitRequestDraft: Sendable {
    public let requestType: UnitRequestType
    public let subject: String
    public let why: String?
    public let mustHear: String?
    public let listenerAge: ListenerAgeBracket?
    public let lane: ListeningLane?
    public let contactName: String?
    public let contactEmail: String?
}

public enum UnitRequestValidationError: Error, Sendable, Equatable {
    case emptySubject
    case subjectTooLong
    case whyTooLong
    case mustHearTooLong
    case contactNameTooLong
    case contactEmailTooLong
    case invalidContactEmail

    public var message: String {
        switch self {
        case .emptySubject: "Tell us which artist or topic you have in mind."
        case .subjectTooLong: "Keep the artist or topic under \(UnitRequestLimits.subject) characters."
        case .whyTooLong: "Keep “why” under \(UnitRequestLimits.why) characters."
        case .mustHearTooLong: "Keep must-hear picks under \(UnitRequestLimits.mustHear) characters."
        case .contactNameTooLong: "Keep your name under \(UnitRequestLimits.contactName) characters."
        case .contactEmailTooLong: "That email address is too long."
        case .invalidContactEmail: "That email address doesn’t look right."
        }
    }
}

private let contactEmailRegex = try! NSRegularExpression(pattern: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#)

/// Trims a field; turns a blank string into `nil` so optional fields stay absent. Mirrors the
/// `optionalText` Zod transform in `src/domain/unit-requests.ts`.
private func trimmedOrNil(_ value: String) -> String? {
    let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? nil : trimmed
}

/// Mirrors `validateUnitRequest` in `src/domain/unit-requests.ts`.
public func validateUnitRequest(
    requestType: UnitRequestType,
    subject: String,
    why: String,
    mustHear: String,
    listenerAge: ListenerAgeBracket?,
    lane: ListeningLane?,
    contactName: String,
    contactEmail: String
) -> Result<UnitRequestDraft, UnitRequestValidationError> {
    let trimmedSubject = subject.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmedSubject.isEmpty else { return .failure(.emptySubject) }
    guard trimmedSubject.count <= UnitRequestLimits.subject else { return .failure(.subjectTooLong) }

    let whyValue = trimmedOrNil(why)
    if let whyValue, whyValue.count > UnitRequestLimits.why { return .failure(.whyTooLong) }

    let mustHearValue = trimmedOrNil(mustHear)
    if let mustHearValue, mustHearValue.count > UnitRequestLimits.mustHear { return .failure(.mustHearTooLong) }

    let contactNameValue = trimmedOrNil(contactName)
    if let contactNameValue, contactNameValue.count > UnitRequestLimits.contactName { return .failure(.contactNameTooLong) }

    let contactEmailValue = trimmedOrNil(contactEmail)
    if let contactEmailValue {
        if contactEmailValue.count > UnitRequestLimits.contactEmail { return .failure(.contactEmailTooLong) }
        let range = NSRange(contactEmailValue.startIndex..., in: contactEmailValue)
        guard contactEmailRegex.firstMatch(in: contactEmailValue, range: range) != nil else {
            return .failure(.invalidContactEmail)
        }
    }

    return .success(UnitRequestDraft(
        requestType: requestType,
        subject: trimmedSubject,
        why: whyValue,
        mustHear: mustHearValue,
        listenerAge: listenerAge,
        lane: lane,
        contactName: contactNameValue,
        contactEmail: contactEmailValue?.lowercased()
    ))
}

/// Mirrors `UnitRequestFailure` in `src/domain/unit-requests.ts`, minus `'not-configured'` — the
/// native app's `SupabaseSecrets` is a compile-time constant that's always present, so there's no
/// native equivalent of "this build has no backend configured." An unreachable backend just
/// surfaces as `.network` like any other connectivity failure.
public enum UnitRequestFailure: Sendable, Equatable {
    case disabled
    case rateLimited
    case invalid
    case network

    public var copy: String {
        switch self {
        case .disabled: "Requests are paused right now. Please try again later."
        case .rateLimited: "We’ve received a lot of requests just now. Please try again in an hour."
        case .invalid: "Something in the form couldn’t be sent. Check each field and try again."
        case .network: "Couldn’t send your request. Check your connection and try again."
        }
    }
}

/// Mirrors `classifyUnitRequestError` in `src/domain/unit-requests.ts`.
public func classifyUnitRequestError(_ error: Error) -> UnitRequestFailure {
    let message = (error as? SupabaseError)?.message ?? String(describing: error)
    if message.contains("unit-requests-disabled") { return .disabled }
    if message.contains("rate-limited") { return .rateLimited }
    if message.contains("invalid unit request") { return .invalid }
    return .network
}
