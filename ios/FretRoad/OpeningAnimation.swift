// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
import CoreText
import SwiftUI

/// The intro that plays over the night sky each time the app opens.
/// iOS first shows the static launch screen (the plain LaunchBackground colour), then this view
/// takes over on the same colour, so the hand-off is seamless: stars come out, the pick logo
/// appears, the road winds up through it, the pin drops in and the name rises underneath.
/// It holds until the game has loaded, then fades to reveal it.
struct OpeningAnimation: View {
    /// True once the web view has finished loading the game.
    let pageReady: Bool
    /// Called when the intro has faded out and can be removed.
    let onFinished: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var stars = false
    @State private var pick = false
    @State private var road: CGFloat = 0
    @State private var pin = false
    @State private var name = false
    @State private var played = false
    @State private var leaving = false

    /// Longest the intro waits for the game before getting out of the way regardless.
    private static let patience: Duration = .seconds(6)

    var body: some View {
        ZStack {
            Color("LaunchBackground")
            StarField()
                .opacity(stars ? 1 : 0)
            RadialGradient(colors: [Logo.gold.opacity(0.16), .clear],
                           center: .center, startRadius: 0, endRadius: 220)
                .opacity(pin ? 1 : 0)
                .offset(y: -30)
            VStack(spacing: 18) {
                Logo(road: road, pinDropped: pin)
                    .frame(width: 132, height: 132)
                    .scaleEffect(pick ? 1 : 0.82)
                    .opacity(pick ? 1 : 0)
                Text("fretRoad")
                    .font(Self.displayFont(size: 40))
                    .tracking(-1.2)
                    .foregroundStyle(.white)
                    .opacity(name ? 1 : 0)
                    .offset(y: name ? 0 : 12)
            }
            .offset(y: -20)
            .scaleEffect(leaving ? 1.08 : 1)
        }
        .ignoresSafeArea()
        .opacity(leaving ? 0 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("fretRoad is loading")
        .task { await play() }
        .task {
            guard (try? await Task.sleep(for: Self.patience)) != nil else { return }
            leave()
        }
        // Leave once both are true, in whichever order they happen. This closure is rebuilt each
        // time the id changes, so it reads current values. (play() must not check pageReady itself:
        // its task keeps the first view value, where pageReady is still false.)
        .task(id: pageReady && played) { if pageReady && played { leave() } }
    }

    private func play() async {
        if reduceMotion {
            // A plain fade: no movement, no drawing.
            withAnimation(.easeOut(duration: 0.35)) { stars = true; pick = true; road = 1; pin = true; name = true }
            try? await Task.sleep(for: .milliseconds(600))
        } else {
            withAnimation(.easeOut(duration: 0.6)) { stars = true }
            try? await Task.sleep(for: .milliseconds(100))
            withAnimation(.spring(response: 0.55, dampingFraction: 0.78)) { pick = true }
            try? await Task.sleep(for: .milliseconds(250))
            withAnimation(.easeInOut(duration: 0.7)) { road = 1 }
            try? await Task.sleep(for: .milliseconds(600))
            withAnimation(.spring(response: 0.4, dampingFraction: 0.55)) { pin = true }
            try? await Task.sleep(for: .milliseconds(150))
            withAnimation(.easeOut(duration: 0.45)) { name = true }
            try? await Task.sleep(for: .milliseconds(550))
        }
        played = true
    }

    private func leave() {
        guard !leaving else { return }
        withAnimation(.easeIn(duration: reduceMotion ? 0.3 : 0.45)) { leaving = true }
        Task {
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 320 : 470))
            onFinished()
        }
    }

    /// Bricolage Grotesque, the game's display face, loaded from the bundled web fonts.
    /// Falls back to the system's rounded face if the file cannot be read.
    private static func displayFont(size: CGFloat) -> Font {
        if let name = displayFaceName { return .custom(name, size: size).weight(.heavy) }
        return .system(size: size, weight: .heavy, design: .rounded)
    }

    private static let displayFaceName: String? = {
        guard let url = Bundle.main.resourceURL?
                .appendingPathComponent("web/fonts/bricolage-grotesque-latin-wght-normal.woff2"),
              let faces = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor],
              let face = faces.first,
              let name = CTFontDescriptorCopyAttribute(face, kCTFontNameAttribute) as? String
        else { return nil }
        CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        return UIFont(name: name, size: 12) == nil ? nil : name
    }()
}

// MARK: - The logo, drawn from the same paths as assets/logo.svg

private struct Logo: View {
    static let gold = Color(red: 0xE6 / 255, green: 0xB9 / 255, blue: 0x5F / 255)
    static let teal = Color(red: 0x63 / 255, green: 0xD8 / 255, blue: 0xC3 / 255)
    static let night = Color(red: 0x0A / 255, green: 0x0F / 255, blue: 0x2B / 255)

    /// How much of the road is drawn, 0 to 1.
    var road: CGFloat
    var pinDropped: Bool

    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width, geo.size.height) / 120
            ZStack {
                PickShape()
                    .fill(LinearGradient(colors: [Color(red: 0x3A / 255, green: 0x2F / 255, blue: 0x70 / 255),
                                                  Color(red: 0xC9 / 255, green: 0x60 / 255, blue: 0x7E / 255)],
                                         startPoint: .top, endPoint: .bottom))
                PickShape()
                    .stroke(Self.gold.opacity(0.7), lineWidth: 4 * s)
                RoadShape()
                    .trim(from: 0, to: road)
                    .stroke(Self.night, style: StrokeStyle(lineWidth: 12 * s, lineCap: .round))
                RoadShape()
                    .trim(from: 0, to: road)
                    .stroke(Self.gold, style: StrokeStyle(lineWidth: 2.4 * s, lineCap: .round, dash: [1 * s, 7 * s]))
                Pin(s: s)
                    .position(x: 76 * s, y: 40 * s)
                    .offset(y: pinDropped ? 0 : -26 * s)
                    .opacity(pinDropped ? 1 : 0)
            }
            .frame(width: 120 * s, height: 120 * s)
        }
        .aspectRatio(1, contentMode: .fit)
    }
}

private struct Pin: View {
    var s: CGFloat
    var body: some View {
        ZStack {
            Circle().fill(Logo.teal.opacity(0.3)).frame(width: 18 * s, height: 18 * s)
            Circle().fill(Logo.teal).frame(width: 9 * s, height: 9 * s)
            Capsule().fill(Logo.teal).frame(width: 1.8 * s, height: 18 * s).offset(y: 13 * s)
        }
        .frame(width: 18 * s, height: 18 * s)
    }
}

/// Maps the logo's 120 x 120 SVG coordinates into the shape's rect.
private func logoPoint(_ x: CGFloat, _ y: CGFloat, in rect: CGRect) -> CGPoint {
    let s = min(rect.width, rect.height) / 120
    return CGPoint(x: rect.minX + x * s, y: rect.minY + y * s)
}

/// M60 108 C22 80 14 40 28 24 C40 12 80 12 92 24 C106 40 98 80 60 108 Z
private struct PickShape: Shape {
    func path(in rect: CGRect) -> Path {
        let p = { (x: CGFloat, y: CGFloat) in logoPoint(x, y, in: rect) }
        var path = Path()
        path.move(to: p(60, 108))
        path.addCurve(to: p(28, 24), control1: p(22, 80), control2: p(14, 40))
        path.addCurve(to: p(92, 24), control1: p(40, 12), control2: p(80, 12))
        path.addCurve(to: p(60, 108), control1: p(106, 40), control2: p(98, 80))
        path.closeSubpath()
        return path
    }
}

/// M60 100 C38 82 78 70 60 52 S52 38 62 28, drawn from the bottom of the pick upward.
private struct RoadShape: Shape {
    func path(in rect: CGRect) -> Path {
        let p = { (x: CGFloat, y: CGFloat) in logoPoint(x, y, in: rect) }
        var path = Path()
        path.move(to: p(60, 100))
        path.addCurve(to: p(60, 52), control1: p(38, 82), control2: p(78, 70))
        // The SVG's smooth curve (S) reflects the previous control point (78,70) about (60,52).
        path.addCurve(to: p(62, 28), control1: p(42, 34), control2: p(52, 38))
        return path
    }
}

// MARK: - Night sky

/// A fixed scatter of stars, the same on every launch, brighter toward the top.
private struct StarField: View {
    private struct Star { let x, y, r, a: CGFloat }

    private static let stars: [Star] = {
        var seed: UInt64 = 0x5EED_F7E7
        func next() -> CGFloat {
            seed = seed &* 6364136223846793005 &+ 1442695040888963407
            return CGFloat(seed >> 33) / CGFloat(UInt32.max >> 1)
        }
        return (0..<90).map { _ in
            let y = next()
            return Star(x: next(), y: y, r: 0.5 + next() * 1.1, a: (0.25 + next() * 0.6) * (1 - y * 0.6))
        }
    }()

    var body: some View {
        Canvas { context, size in
            for star in Self.stars {
                let rect = CGRect(x: star.x * size.width, y: star.y * size.height,
                                  width: star.r * 2, height: star.r * 2)
                context.fill(Path(ellipseIn: rect), with: .color(.white.opacity(star.a)))
            }
        }
        .allowsHitTesting(false)
    }
}
