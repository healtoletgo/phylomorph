# Ephemeris comparison

Run `cargo test -p arising orbit -- --nocapture` from the repository root. The committed
CSV comes from running Bedrock's `airOf` and Landfall's `heaven` at `c3f410f8`.
`orbit-reference.mjs` rebuilds the CSV offline from a temporary archive of those
sources. June 21 at 40° is sampled from dawn through midnight. Other samples cover
date rollover, December, both geographic poles, lunar horizon fade, partial and
total lunar eclipse, and dates on either side of the 1970 epoch.

The reference reads local mean solar hour as UT at longitude zero. Latitude is
given in degrees north, compass bearings run clockwise from north, and elevations
are measured in radians. The Rust port rotates ecliptic unit vectors into the
equator of date and projects them into east, up, north coordinates. To sample the
celestial frame, multiply a horizon vector by the matrix whose three columns are
the J2000 directions of local east, up and north. The rotation includes reference
sidereal time and precession.

The Moon's drawn radius is ten times its apparent angular radius from its
distance. The Sun's analytic core reaches unity at the returned angular radius,
which incorporates Bedrock's tenfold magnification and elevation-dependent glare
compensation. The radius comparison derives this value from Bedrock's uploaded
core falloff. The Sun's halo and apparent edge after composition depend on the
sky pass. The lunar eclipse coverage is the umbral fraction, and lunar visibility
also includes the reference horizon fade.

Across 17 fixture observations, both body vectors matched the uploaded reference
vectors component for component. The largest radius difference was 2.093 × 10⁻⁹
radians. The test also checks both directions of date rollover when the hour
extends beyond the named day. These are host-side measurements of inputs to the
renderer.
