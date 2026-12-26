use rl_shared::RlRng;
use serde::{Deserialize, Serialize};

/// Serializable dense layer weights matching ONNX `Gemm(transB=1)` layout:
/// `weights` has shape `[out_dim, in_dim]` in row-major order, `bias` has shape `[out_dim]`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DenseLayerWeights {
    pub in_dim: usize,
    pub out_dim: usize,
    pub activation: String,
    pub weights: Vec<f32>,
    pub bias: Vec<f32>,
}

#[derive(Debug, Clone)]
struct DenseLayer {
    in_dim: usize,
    out_dim: usize,
    relu: bool,
    w: Vec<f32>,
    b: Vec<f32>,
    // Adam optimizer moment estimates
    m_w: Vec<f32>,
    v_w: Vec<f32>,
    m_b: Vec<f32>,
    v_b: Vec<f32>,
}

impl DenseLayer {
    fn new(in_dim: usize, out_dim: usize, relu: bool, rng: &mut RlRng) -> Self {
        let n_w = out_dim * in_dim;
        let limit = if relu {
            (6.0 / (in_dim.max(1) as f64)).sqrt()
        } else {
            0.05
        };
        let mut w = Vec::with_capacity(n_w);
        for _ in 0..n_w {
            let u = rng.next_f64() * 2.0 - 1.0;
            w.push((u * limit) as f32);
        }
        Self {
            in_dim,
            out_dim,
            relu,
            w,
            b: vec![0.0; out_dim],
            m_w: vec![0.0; n_w],
            v_w: vec![0.0; n_w],
            m_b: vec![0.0; out_dim],
            v_b: vec![0.0; out_dim],
        }
    }

    fn from_weights(spec: &DenseLayerWeights) -> Result<Self, String> {
        let expected = spec.in_dim.saturating_mul(spec.out_dim);
        if spec.weights.len() != expected || spec.bias.len() != spec.out_dim {
            return Err(format!(
                "Dense layer shape mismatch: expected {} weights and {} biases",
                expected, spec.out_dim
            ));
        }
        let relu = spec.activation.eq_ignore_ascii_case("relu");
        Ok(Self {
            in_dim: spec.in_dim,
            out_dim: spec.out_dim,
            relu,
            w: spec.weights.clone(),
            b: spec.bias.clone(),
            m_w: vec![0.0; expected],
            v_w: vec![0.0; expected],
            m_b: vec![0.0; spec.out_dim],
            v_b: vec![0.0; spec.out_dim],
        })
    }

    fn to_weights(&self) -> DenseLayerWeights {
        DenseLayerWeights {
            in_dim: self.in_dim,
            out_dim: self.out_dim,
            activation: if self.relu { "relu".into() } else { "linear".into() },
            weights: self.w.clone(),
            bias: self.b.clone(),
        }
    }

    fn forward_raw(&self, input: &[f32]) -> (Vec<f32>, Vec<f32>) {
        let mut pre = vec![0.0f32; self.out_dim];
        let mut out = vec![0.0f32; self.out_dim];
        for o in 0..self.out_dim {
            let row = &self.w[o * self.in_dim..(o + 1) * self.in_dim];
            let mut sum = self.b[o];
            for i in 0..self.in_dim {
                sum += row[i] * input[i];
            }
            pre[o] = sum;
            out[o] = if self.relu && sum < 0.0 { 0.0 } else { sum };
        }
        (pre, out)
    }

    fn copy_params_from(&mut self, src: &DenseLayer) {
        self.w.copy_from_slice(&src.w);
        self.b.copy_from_slice(&src.b);
    }
}

/// Pure-Rust 2-hidden-layer MLP Q-network trained with Huber loss and Adam.
#[derive(Debug, Clone)]
pub struct MlpNetwork {
    pub input_dim: usize,
    pub hidden_units: usize,
    pub output_dim: usize,
    layers: Vec<DenseLayer>,
    adam_step: u64,
}

impl MlpNetwork {
    pub fn new(input_dim: usize, hidden_units: usize, output_dim: usize, rng: &mut RlRng) -> Self {
        let in_d = input_dim.max(1);
        let hid = hidden_units.clamp(4, 256);
        let out_d = output_dim.max(1);
        let layers = vec![
            DenseLayer::new(in_d, hid, true, rng),
            DenseLayer::new(hid, hid, true, rng),
            DenseLayer::new(hid, out_d, false, rng),
        ];
        Self {
            input_dim: in_d,
            hidden_units: hid,
            output_dim: out_d,
            layers,
            adam_step: 0,
        }
    }

    pub fn from_layer_weights(specs: &[DenseLayerWeights]) -> Result<Self, String> {
        if specs.is_empty() {
            return Err("DQN network has no layers".into());
        }
        let mut layers = Vec::with_capacity(specs.len());
        for (idx, s) in specs.iter().enumerate() {
            if idx > 0 && specs[idx - 1].out_dim != s.in_dim {
                return Err(format!("Layer {idx} in_dim does not match previous out_dim"));
            }
            layers.push(DenseLayer::from_weights(s)?);
        }
        let input_dim = layers[0].in_dim;
        let output_dim = layers.last().unwrap().out_dim;
        let hidden_units = if layers.len() > 1 { layers[0].out_dim } else { output_dim };
        Ok(Self {
            input_dim,
            hidden_units,
            output_dim,
            layers,
            adam_step: 0,
        })
    }

    pub fn layer_shape(&self) -> Vec<usize> {
        let mut shape = Vec::with_capacity(self.layers.len() + 1);
        shape.push(self.input_dim);
        for l in &self.layers {
            shape.push(l.out_dim);
        }
        shape
    }

    pub fn export_weights(&self) -> Vec<DenseLayerWeights> {
        self.layers.iter().map(DenseLayer::to_weights).collect()
    }

    pub fn copy_from(&mut self, other: &MlpNetwork) {
        if self.layers.len() != other.layers.len() {
            *self = other.clone();
            return;
        }
        for (dst, src) in self.layers.iter_mut().zip(other.layers.iter()) {
            if dst.in_dim == src.in_dim && dst.out_dim == src.out_dim {
                dst.copy_params_from(src);
            } else {
                *dst = src.clone();
            }
        }
    }

    /// Forward pass returning Q-values for each action.
    pub fn forward(&self, input: &[f32]) -> Vec<f32> {
        let mut cur = input.to_vec();
        for layer in &self.layers {
            let (_, next) = layer.forward_raw(&cur);
            cur = next;
        }
        cur
    }

    /// Performs one mini-batch Adam step minimizing Huber loss on `(state, action_idx, target_q)`.
    /// Returns mean batch Huber loss.
    pub fn train_batch(&mut self, samples: &[(&[f32], usize, f32)], lr: f32) -> f32 {
        if samples.is_empty() {
            return 0.0;
        }

        let n_layers = self.layers.len();
        let mut grad_w: Vec<Vec<f32>> = self.layers.iter().map(|l| vec![0.0; l.w.len()]).collect();
        let mut grad_b: Vec<Vec<f32>> = self.layers.iter().map(|l| vec![0.0; l.b.len()]).collect();

        let mut total_loss = 0.0f32;
        let inv_batch = 1.0 / (samples.len() as f32);

        for &(state, action_idx, target) in samples {
            if action_idx >= self.output_dim {
                continue;
            }

            // Forward pass caching inputs and pre-activations for backprop.
            let mut inputs: Vec<Vec<f32>> = Vec::with_capacity(n_layers);
            let mut pres: Vec<Vec<f32>> = Vec::with_capacity(n_layers);
            let mut cur = state.to_vec();
            for layer in &self.layers {
                inputs.push(cur.clone());
                let (pre, out) = layer.forward_raw(&cur);
                pres.push(pre);
                cur = out;
            }

            // Huber loss (delta = 1.0) on selected action Q-value.
            let diff = cur[action_idx] - target;
            let abs_d = diff.abs();
            total_loss += if abs_d <= 1.0 {
                0.5 * diff * diff
            } else {
                abs_d - 0.5
            };
            let d_loss = diff.clamp(-1.0, 1.0) * inv_batch;

            let mut delta = vec![0.0f32; self.output_dim];
            delta[action_idx] = d_loss;

            // Backpropagation through layers in reverse.
            for l_idx in (0..n_layers).rev() {
                let layer = &self.layers[l_idx];
                let layer_in = &inputs[l_idx];
                let gw = &mut grad_w[l_idx];
                let gb = &mut grad_b[l_idx];

                for o in 0..layer.out_dim {
                    let d = delta[o];
                    if d == 0.0 {
                        continue;
                    }
                    gb[o] += d;
                    let row_start = o * layer.in_dim;
                    for i in 0..layer.in_dim {
                        gw[row_start + i] += d * layer_in[i];
                    }
                }

                if l_idx > 0 {
                    let mut prev_delta = vec![0.0f32; layer.in_dim];
                    for o in 0..layer.out_dim {
                        let d = delta[o];
                        if d == 0.0 {
                            continue;
                        }
                        let row = &layer.w[o * layer.in_dim..(o + 1) * layer.in_dim];
                        for i in 0..layer.in_dim {
                            prev_delta[i] += row[i] * d;
                        }
                    }
                    if self.layers[l_idx - 1].relu {
                        let prev_pre = &pres[l_idx - 1];
                        for i in 0..prev_delta.len() {
                            if prev_pre[i] <= 0.0 {
                                prev_delta[i] = 0.0;
                            }
                        }
                    }
                    delta = prev_delta;
                }
            }
        }

        // Adam parameter update with gradient clipping.
        self.adam_step += 1;
        let beta1 = 0.9f32;
        let beta2 = 0.999f32;
        let eps = 1e-8f32;
        let t = self.adam_step as i32;
        let bc1 = 1.0 - beta1.powi(t);
        let bc2 = 1.0 - beta2.powi(t);

        for (l_idx, layer) in self.layers.iter_mut().enumerate() {
            let gw = &grad_w[l_idx];
            let gb = &grad_b[l_idx];

            for i in 0..layer.w.len() {
                let g = gw[i].clamp(-5.0, 5.0);
                layer.m_w[i] = beta1 * layer.m_w[i] + (1.0 - beta1) * g;
                layer.v_w[i] = beta2 * layer.v_w[i] + (1.0 - beta2) * g * g;
                let m_hat = layer.m_w[i] / bc1;
                let v_hat = layer.v_w[i] / bc2;
                let next_w = layer.w[i] - lr * m_hat / (v_hat.sqrt() + eps);
                if next_w.is_finite() {
                    layer.w[i] = next_w;
                }
            }

            for o in 0..layer.b.len() {
                let g = gb[o].clamp(-5.0, 5.0);
                layer.m_b[o] = beta1 * layer.m_b[o] + (1.0 - beta1) * g;
                layer.v_b[o] = beta2 * layer.v_b[o] + (1.0 - beta2) * g * g;
                let m_hat = layer.m_b[o] / bc1;
                let v_hat = layer.v_b[o] / bc2;
                let next_b = layer.b[o] - lr * m_hat / (v_hat.sqrt() + eps);
                if next_b.is_finite() {
                    layer.b[o] = next_b;
                }
            }
        }

        total_loss * inv_batch
    }
}
