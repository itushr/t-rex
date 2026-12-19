use crate::collision::check_collision;
use crate::constants::*;
use crate::dino::Dino;
use crate::obstacle::Obstacle;
use crate::obstacle_types::ALL_SPECS;
use crate::settings::TrexSettings;
use game_shared::{EventField, EventQueue, EventValue, GameEvent, GameRng};

pub fn update_obstacles(
    obstacles: &mut Vec<Obstacle>, history: &mut Vec<usize>, dt: f64,
    speed_mps: f64, settings: &TrexSettings, rng: &mut GameRng,
) {
    for ob in obstacles.iter_mut() { ob.update(dt, speed_mps); }
    obstacles.retain(|o| !o.remove);
    if let Some(last) = obstacles.last_mut() {
        if !last.following_created && last.is_visible() && (last.x + last.width + last.gap) < WORLD_WIDTH {
            if let Some(ob) = spawn_allowed_obstacle(history, speed_mps, settings, rng) {
                last.following_created = true;
                obstacles.push(ob);
            }
        }
    } else if let Some(ob) = spawn_allowed_obstacle(history, speed_mps, settings, rng) {
        obstacles.push(ob);
    }
}

fn spawn_allowed_obstacle(
    history: &mut Vec<usize>, speed_mps: f64, settings: &TrexSettings, rng: &mut GameRng,
) -> Option<Obstacle> {
    let mut candidates: Vec<usize> = Vec::new();
    for (idx, spec) in ALL_SPECS.iter().enumerate() {
        let is_bird = spec.kind.is_bird();
        if (is_bird && !settings.bird) || (!is_bird && !settings.cactus) { continue; }
        let speed_ok = (is_bird && !settings.cactus) || speed_mps >= spec.min_speed;
        if speed_ok && !is_duplicate_limit(history, idx) { candidates.push(idx); }
    }
    if candidates.is_empty() {
        for (idx, spec) in ALL_SPECS.iter().enumerate() {
            let is_bird = spec.kind.is_bird();
            if (is_bird && settings.bird) || (!is_bird && settings.cactus) { candidates.push(idx); }
        }
    }
    if candidates.is_empty() { return None; }
    let pick = candidates[rng.range_i32(0, (candidates.len() as i32) - 1) as usize];
    history.insert(0, pick);
    history.truncate(MAX_OBSTACLE_DUPLICATION);
    Some(Obstacle::spawn(ALL_SPECS[pick], speed_mps, rng))
}

fn is_duplicate_limit(history: &[usize], idx: usize) -> bool {
    history.iter().take_while(|&&h| h == idx).count() >= MAX_OBSTACLE_DUPLICATION
}

pub fn check_cleared_and_collision(
    obstacles: &mut [Obstacle], dino: &Dino, events: &mut EventQueue, score: u32,
) -> bool {
    for ob in obstacles.iter_mut() {
        if !ob.cleared && (ob.x + ob.width) < dino.x {
            ob.cleared = true;
            events.push(
                GameEvent::new("obstacle_cleared", 1.0)
                    .with_field("obstacle_type", EventValue::Text(ob.kind.as_str().into()))
                    .with_field("score", EventValue::Number(score as f64)),
            );
        }
    }
    obstacles
        .first()
        .map(|ob| check_collision(dino.outer_box(), dino.ducking, ob.outer_box(), &ob.collision_boxes))
        .unwrap_or(false)
}

pub fn push_game_over_event(events: &mut EventQueue, score: u32, high_score: u32, distance: f64) {
    let mut ev = GameEvent::new("game_over", score as f64);
    ev.fields = vec![
        EventField { key: "score", value: EventValue::Number(score as f64) },
        EventField { key: "high_score", value: EventValue::Number(high_score as f64) },
        EventField { key: "distance_ran", value: EventValue::Number(distance) },
    ];
    events.push(ev);
}
