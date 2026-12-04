import SwiftUI

/// A one-time, paginated "required reading" gate shown right after onboarding setup. Mirrors
/// Expo's `src/app/field-manual.tsx`, which pages through the `intro`/`note`/
/// `not-archiving-careers` sections of `src/content/front-matter.v1.json`.
struct FieldManualView: View {
    let onComplete: () -> Void

    private struct Page {
        let heading: String
        let paragraphs: [String]
        let callout: String?
    }

    private let pages: [Page] = [
        Page(
            heading: "Intro",
            paragraphs: [
                "This guide is meant to be used, not studied in silence. There are no quizzes, no right " +
                "answers, and no expectation that a child understand everything right away. The purpose is " +
                "exposure. Play the songs. Let them sit in the background. Let kids ask questions. Let them " +
                "ignore it sometimes. Music works on its own timeline.",
                "Each artist section is built around a single passed-down track and a short explanation of " +
                "why that music still matters. For younger kids, the song is enough. Movement, melody, " +
                "repetition, and feeling do the teaching long before words do.",
                "Adults using this guide don't need to be experts. You don't have to explain eras, sales " +
                "numbers, or cultural debates unless a child asks. The best use of this guide is casual and " +
                "consistent. Over time, familiarity turns into curiosity.",
                "Some songs may raise questions about language, emotion, or behavior. Use those moments to " +
                "talk, not to lecture. This guide assumes adult discretion and encourages context over " +
                "censorship. There is no penalty for adjusting the pace.",
            ],
            callout: "This guide doesn't aim to define Hip-Hop and R&B for the next generation. It simply " +
                "opens the door and plays the music loud enough for them to walk in when they're ready."
        ),
        Page(
            heading: "A Note on This Guide",
            paragraphs: [
                "This guide wasn't built to chase what's new. It was built to pass down what lasted.",
                "The goal is simple: preserve the songs that still move people, even after the moment, the " +
                "rollout, or the spotlight has faded. Some of the artists in this volume are less active " +
                "now. Some are no longer with us. That doesn't weaken the music.",
                "Music is subjective. Always has been. This guide isn't the official law of Hip-Hop and " +
                "R&B, and it isn't trying to be. It's one perspective, shaped by lived experience and " +
                "cultural memory. Disagreeing is allowed. The only real rule here is to listen with " +
                "curiosity.",
                "We also pause here to acknowledge the passings of Takeoff and Mac Miller, two artists " +
                "whose work continues to resonate well beyond their time. This guide treats their " +
                "contributions with respect — not nostalgia.",
                "Think of this not as a syllabus carved in stone, but as a crate left open. Take what " +
                "speaks to you. Question what doesn't. Add your own records when the time feels right.",
            ],
            callout: nil
        ),
        Page(
            heading: "We're not archiving careers.",
            paragraphs: [
                "We're passing down bangers like family recipes. Somebody might be inactive. Cool. The " +
                "song still alive. Somebody fell off. So what. The record didn't.",
                "Kids don't care about Billboard timelines or thinkpieces. They care if it knocks.",
                "A kid hearing \u{201C}Crank That,\u{201D} \u{201C}Irreplaceable,\u{201D} or \u{201C}In Da " +
                "Club\u{201D} don't need context. The body understands first. History comes later.",
            ],
            callout: "That's real education."
        ),
    ]

    @State private var page = 0

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(pages[page].heading.uppercased()).lrScreenTitle()
                    ForEach(pages[page].paragraphs, id: \.self) { paragraph in
                        Text(paragraph).font(.body).lineSpacing(4)
                    }
                    if let callout = pages[page].callout {
                        Text(callout)
                            .font(.body.italic())
                            .padding(16)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(LRTheme.selectedTint)
                            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                }
                .padding(LRTheme.mainGutter)
            }
            Divider().overlay(LRTheme.divider)
            HStack(spacing: 10) {
                if page > 0 {
                    LRPillButton(title: "Previous page", style: .outline) { page -= 1 }
                }
                LRPillButton(title: page == pages.count - 1 ? "Continue" : "Next page") {
                    if page == pages.count - 1 {
                        onComplete()
                    } else {
                        page += 1
                    }
                }
            }
            .padding(LRTheme.mainGutter)
        }
        .background(LRTheme.warmPaper)
    }
}
