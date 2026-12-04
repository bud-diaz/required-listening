import Testing
@testable import ListeningRequiredCore

@Test("A unit's overview is only complete once all three sections are acknowledged")
func unitOverviewCompletion() {
    let unitID = "chief-keef"
    var acks: [UnitOverviewAck] = []
    #expect(!Progress.isUnitOverviewComplete(acks, unitID: unitID))
    #expect(Progress.firstIncompleteUnitOverviewSection(acks, unitID: unitID) == .why)

    acks.append(UnitOverviewAck(unitID: unitID, section: .why))
    #expect(Progress.firstIncompleteUnitOverviewSection(acks, unitID: unitID) == .music)

    acks.append(UnitOverviewAck(unitID: unitID, section: .music))
    acks.append(UnitOverviewAck(unitID: unitID, section: .briefing))
    #expect(Progress.isUnitOverviewComplete(acks, unitID: unitID))
    #expect(Progress.firstIncompleteUnitOverviewSection(acks, unitID: unitID) == nil)
}

@Test("Acknowledgements for a different unit don't count")
func unitOverviewScopedPerUnit() {
    let acks = [
        UnitOverviewAck(unitID: "rihanna", section: .why),
        UnitOverviewAck(unitID: "rihanna", section: .music),
        UnitOverviewAck(unitID: "rihanna", section: .briefing),
    ]
    #expect(!Progress.isUnitOverviewComplete(acks, unitID: "chief-keef"))
}

@Test("Lane gating hides stricter lessons from visibleLessons and nextLesson")
func laneGatingOnLessons() {
    let lessons = [
        LessonSummary(id: "l1", minLane: .younger),
        LessonSummary(id: "l2", minLane: .guided),
        LessonSummary(id: "l3", minLane: .younger),
    ]
    #expect(Progress.visibleLessons(lessons, lane: .younger).map(\.id) == ["l1", "l3"])
    #expect(Progress.visibleLessons(lessons, lane: .full).map(\.id) == ["l1", "l2", "l3"])
    #expect(Progress.nextLesson(lessons, after: "l1", lane: .younger)?.id == "l3")
    #expect(Progress.nextLesson(lessons, after: "l3", lane: .younger) == nil)
}

@Test("A unit's route is complete only once every lane-visible lesson is explored")
func routeCompletionRequiresAllVisibleLessons() {
    let lessons = [
        LessonSummary(id: "l1", minLane: .younger),
        LessonSummary(id: "l2", minLane: .guided),
    ]
    let onlyFirstExplored = [ExploredRef(collectionID: coreCollectionID, lessonID: "l1")]
    #expect(!Progress.isRouteComplete(lessons, lane: .full, explored: onlyFirstExplored))
    #expect(Progress.isRouteComplete(lessons, lane: .younger, explored: onlyFirstExplored))

    let bothExplored = onlyFirstExplored + [ExploredRef(collectionID: coreCollectionID, lessonID: "l2")]
    #expect(Progress.isRouteComplete(lessons, lane: .full, explored: bothExplored))
}

@Test("A unit with no lane-visible lessons is never marked complete")
func routeNeverCompleteWithoutVisibleLessons() {
    let lessons = [LessonSummary(id: "l1", minLane: .full)]
    #expect(!Progress.isRouteComplete(lessons, lane: .younger, explored: []))
}

@Test("Explored lesson count moves after a single lesson, unlike isRouteComplete")
func exploredLessonCountIsPartial() {
    let lessons = [
        LessonSummary(id: "l1", minLane: .younger),
        LessonSummary(id: "l2", minLane: .younger),
        LessonSummary(id: "l3", minLane: .guided),
    ]
    let onlyFirstExplored = [ExploredRef(collectionID: coreCollectionID, lessonID: "l1")]
    #expect(Progress.exploredLessonCount(lessons, lane: .younger, explored: onlyFirstExplored) == 1)
    #expect(!Progress.isRouteComplete(lessons, lane: .younger, explored: onlyFirstExplored))

    let bothVisibleExplored = onlyFirstExplored + [ExploredRef(collectionID: coreCollectionID, lessonID: "l2")]
    #expect(Progress.exploredLessonCount(lessons, lane: .younger, explored: bothVisibleExplored) == 2)
    #expect(Progress.isRouteComplete(lessons, lane: .younger, explored: bothVisibleExplored))

    // Lessons outside the current lane don't count toward the total.
    #expect(Progress.exploredLessonCount(lessons, lane: .full, explored: bothVisibleExplored) == 2)
}
