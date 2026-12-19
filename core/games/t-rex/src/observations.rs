use crate::dino::Dino;
use crate::obstacle::Obstacle;
use game_shared::ObservationMap;

pub const NUMERIC_OBS_KEYS: [&str; 24] = [
    "speed", "distance_ran", "score", "high_score", "dino_x", "dino_y", "dino_vy", "jumping",
    "ducking", "crashed", "obstacle1_x", "obstacle1_y", "obstacle1_width", "obstacle1_height",
    "obstacle1_size", "obstacle1_type_id", "obstacle1_gap", "obstacle2_x", "obstacle2_y",
    "obstacle2_width", "obstacle2_height", "obstacle2_size", "obstacle2_type_id", "time_to_impact",
];

fn nearest_two(obstacles: &[Obstacle], dino_x: f64) -> (Option<&Obstacle>, Option<&Obstacle>) {
    let mut upcoming: Vec<&Obstacle> =
        obstacles.iter().filter(|o| o.x + o.width > dino_x).collect();
    upcoming.sort_by(|a, b| a.x.total_cmp(&b.x));
    (upcoming.first().copied(), upcoming.get(1).copied())
}

fn obs_fields(o: Option<&Obstacle>) -> (f64, f64, f64, f64, f64, &'static str, f64, f64) {
    match o {
        Some(ob) => (
            ob.x, ob.y, ob.width, ob.height, ob.size as f64,
            ob.kind.as_str(), ob.kind.type_id() as f64, ob.gap,
        ),
        None => (-1.0, -1.0, 0.0, 0.0, 0.0, "none", 0.0, 0.0),
    }
}

pub fn build_observations(
    dino: &Dino, obstacles: &[Obstacle], speed: f64, distance: f64, score: u32, high_score: u32, crashed: bool,
) -> ObservationMap {
    let (o1, o2) = nearest_two(obstacles, dino.x);
    let tti = o1.filter(|_| speed > 0.0).map(|o| ((o.x - dino.x).max(0.0)) / speed).unwrap_or(-1.0);
    let a = obs_fields(o1);
    let b = obs_fields(o2);
    let mut map = ObservationMap::with_capacity(26);
    map.push_number("speed", speed);
    map.push_number("distance_ran", distance);
    map.push_number("score", score as f64);
    map.push_number("high_score", high_score as f64);
    map.push_number("dino_x", dino.x);
    map.push_number("dino_y", dino.y);
    map.push_number("dino_vy", dino.jump_velocity);
    map.push_bool("jumping", dino.jumping);
    map.push_bool("ducking", dino.ducking);
    map.push_bool("crashed", crashed);
    map.push_number("obstacle1_x", a.0);
    map.push_number("obstacle1_y", a.1);
    map.push_number("obstacle1_width", a.2);
    map.push_number("obstacle1_height", a.3);
    map.push_number("obstacle1_size", a.4);
    map.push_text("obstacle1_type", a.5);
    map.push_number("obstacle1_type_id", a.6);
    map.push_number("obstacle1_gap", a.7);
    map.push_number("obstacle2_x", b.0);
    map.push_number("obstacle2_y", b.1);
    map.push_number("obstacle2_width", b.2);
    map.push_number("obstacle2_height", b.3);
    map.push_number("obstacle2_size", b.4);
    map.push_text("obstacle2_type", b.5);
    map.push_number("obstacle2_type_id", b.6);
    map.push_number("time_to_impact", tti);
    map
}

pub fn build_observation_vector(
    dino: &Dino, obstacles: &[Obstacle], speed: f64, distance: f64, score: u32, high_score: u32, crashed: bool,
) -> Vec<f32> {
    let (o1, o2) = nearest_two(obstacles, dino.x);
    let tti = o1.filter(|_| speed > 0.0).map(|o| ((o.x - dino.x).max(0.0)) / speed).unwrap_or(-1.0);
    let a = obs_fields(o1);
    let b = obs_fields(o2);
    vec![
        speed as f32, distance as f32, score as f32, high_score as f32,
        dino.x as f32, dino.y as f32, dino.jump_velocity as f32,
        f32::from(dino.jumping), f32::from(dino.ducking), f32::from(crashed),
        a.0 as f32, a.1 as f32, a.2 as f32, a.3 as f32, a.4 as f32, a.6 as f32, a.7 as f32,
        b.0 as f32, b.1 as f32, b.2 as f32, b.3 as f32, b.4 as f32, b.6 as f32, tti as f32,
    ]
}
