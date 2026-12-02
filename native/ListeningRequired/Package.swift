// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ListeningRequired",
    platforms: [.iOS(.v17)],
    products: [
        .library(name: "ListeningRequired", targets: ["ListeningRequired"]),
    ],
    targets: [
        .target(
            name: "ListeningRequiredCore",
            path: "ListeningRequired/Core"
        ),
        .target(
            name: "ListeningRequired",
            dependencies: ["ListeningRequiredCore"],
            path: "ListeningRequired",
            exclude: ["Core"]
        ),
        .testTarget(
            name: "ListeningRequiredCoreTests",
            dependencies: ["ListeningRequiredCore"],
            path: "Tests/ListeningRequiredCoreTests"
        ),
    ]
)
