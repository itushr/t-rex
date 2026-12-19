use crate::constants::*;
use crate::dino::{Dino, DinoAnimStatus};
use crate::horizon::HorizonVisuals;
use crate::obstacle::Obstacle;
use crate::score::DistanceMeter;
use crate::settings::TrexSettings;
use crate::world_step::{check_cleared_and_collision, push_game_over_event, update_obstacles};
use game_shared::{AudioQueue, EventQueue, GameEvent, GameRng, GameStatus, Seconds};

pub struct TrexGame {
    pub settings: TrexSettings,
    pub status: GameStatus,
    pub dino: Dino,
    pub obstacles: Vec<Obstacle>,
    pub obstacle_history: Vec<usize>,
    pub horizon: HorizonVisuals,
    pub meter: DistanceMeter,
    pub current_speed: f64,
    pub distance_ran: f64,
    pub running_time: Seconds,
    pub inverted: bool,
    pub invert_timer: Seconds,
    pub last_invert_score: u32,
    pub rng: GameRng,
    pub events: EventQueue,
    pub audio: AudioQueue,
}

impl TrexGame {
    pub fn new(settings: TrexSettings, seed: Option<u64>) -> Self {
        let mut rng = seed.map(GameRng::from_seed).unwrap_or_else(GameRng::from_entropy);
        let horizon = HorizonVisuals::new(&mut rng);
        Self {
            settings, status: GameStatus::Waiting, dino: Dino::new(), obstacles: Vec::new(),
            obstacle_history: Vec::new(), horizon, meter: DistanceMeter::new(),
            current_speed: DEFAULT_SPEED, distance_ran: 0.0, running_time: 0.0,
            inverted: false, invert_timer: 0.0, last_invert_score: 0, rng,
            events: EventQueue::default(), audio: AudioQueue::default(),
        }
    }

    pub fn headless() -> Self { Self::new(TrexSettings::headless(), None) }
    pub fn interactive() -> Self { Self::new(TrexSettings::interactive(), None) }
    pub(crate) fn eff_speed(&self) -> f64 { self.current_speed * self.settings.core.speed }

    fn update_night_cycle(&mut self, dt: f64, score: u32) {
        if !self.settings.night_mode {
            self.inverted = false;
            self.invert_timer = 0.0;
        } else if self.invert_timer > INVERT_FADE_DURATION {
            self.invert_timer = 0.0;
            self.inverted = false;
        } else if self.invert_timer > 0.0 {
            self.invert_timer += dt;
        } else if score > 0 && score % INVERT_DISTANCE == 0 && self.last_invert_score != score {
            self.last_invert_score = score;
            self.invert_timer = dt.max(0.001);
            self.inverted = true;
        }
    }

    fn trigger_game_over(&mut self) {
        self.status = GameStatus::GameOver;
        self.dino.set_status(DinoAnimStatus::Crashed);
        self.meter.commit_high_score(self.distance_ran);
        if self.settings.core.sound {
            self.audio.stop("reached");
            self.audio.play("hit");
        }
        push_game_over_event(&mut self.events, self.meter.current_score, self.meter.high_score, self.distance_ran);
    }

    pub(crate) fn step_playing(&mut self, dt: f64) {
        let speed = self.eff_speed();
        if self.dino.jumping { self.dino.update_jump(dt); } else { self.dino.update_anim(dt); }
        self.running_time += dt;
        let has_obs = self.running_time > CLEAR_TIME;
        if has_obs {
            update_obstacles(&mut self.obstacles, &mut self.obstacle_history, dt, speed, &self.settings, &mut self.rng);
        }
        if self.settings.core.rendering {
            self.horizon.update(dt, speed, self.inverted, &mut self.rng);
        }
        if has_obs && check_cleared_and_collision(&mut self.obstacles, &self.dino, &mut self.events, self.meter.current_score) {
            self.trigger_game_over();
            return;
        }
        self.distance_ran += speed * dt;
        if self.current_speed < MAX_SPEED {
            self.current_speed = (self.current_speed + ACCELERATION * dt * self.settings.core.speed).min(MAX_SPEED);
        }
        if let Some(m) = self.meter.update(dt, self.distance_ran) {
            if self.settings.core.sound { self.audio.play("reached"); }
            self.events.push(GameEvent::new("milestone", m as f64));
        }
        self.update_night_cycle(dt, self.meter.current_score);
    }
}
