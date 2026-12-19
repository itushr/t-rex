use crate::{GameRng, Viewport, WorldRect, WorldSize};

#[test]
fn viewport_converts_standard_meters_to_screen_pixels() {
    let world = WorldSize { width: 12.0, height: 3.0 };
    let vp = Viewport::new(world, 1200.0, 300.0, 2.0);
    assert!((vp.scale - 100.0).abs() < 1e-6);
    let r = vp.to_screen_rect(WorldRect { x: 1.0, y: 1.5, width: 0.5, height: 0.25 });
    assert!((r.x - 100.0).abs() < 1e-6);
    assert!((r.y - 150.0).abs() < 1e-6);
    assert!((r.width - 50.0).abs() < 1e-6);
    assert!((r.height - 25.0).abs() < 1e-6);
}

#[test]
fn rng_produces_values_in_bounds() {
    let mut rng = GameRng::from_seed(12345);
    for _ in 0..50 {
        let i = rng.range_i32(1, 3);
        assert!((1..=3).contains(&i));
        let f = rng.range_f64(2.0, 5.0);
        assert!((2.0..5.0).contains(&f));
    }
}
