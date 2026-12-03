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
            path: "ListeningRequired/Core",
            exclude: ["Networking/Secrets.swift.example"]
        ),
        .target(
            name: "ListeningRequired",
            dependencies: ["ListeningRequiredCore"],
            path: "ListeningRequired",
            exclude: ["Core"],
            resources: [
                .copy("Resources/catalog.v1.json"),
                .copy("Resources/pack-01-soul-foundation.json"),
                .copy("Resources/pack-02-the-new-wave.json"),
            ]
        ),
        .testTarget(
            name: "ListeningRequiredCoreTests",
            dependencies: ["ListeningRequiredCore"],
            path: "Tests/ListeningRequiredCoreTests"
        ),
    ]
)
