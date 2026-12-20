use crate::derived::ast::{BinOp, Expr, FuncOp, UnaryOp, Value};
use std::collections::HashMap;

pub fn eval_expr(expr: &Expr, env: &HashMap<String, Value>) -> Value {
    match expr {
        Expr::Lit(v) => v.clone(),
        Expr::Var(name) => env.get(name).cloned().unwrap_or(Value::Number(0.0)),
        Expr::Unary { op, expr } => {
            let v = eval_expr(expr, env);
            match op {
                UnaryOp::Neg => Value::Number(-v.as_f64()),
                UnaryOp::Not => Value::Bool(!v.as_bool()),
            }
        }
        Expr::Binary { op: BinOp::And, left, right } => {
            Value::Bool(eval_expr(left, env).as_bool() && eval_expr(right, env).as_bool())
        }
        Expr::Binary { op: BinOp::Or, left, right } => {
            Value::Bool(eval_expr(left, env).as_bool() || eval_expr(right, env).as_bool())
        }
        Expr::Binary { op, left, right } => {
            let l = eval_expr(left, env);
            let r = eval_expr(right, env);
            eval_binary(*op, &l, &r)
        }
        Expr::Call { func, args } => eval_call(*func, args, env),
        Expr::Ternary { cond, then_expr, else_expr } => {
            if eval_expr(cond, env).as_bool() { eval_expr(then_expr, env) } else { eval_expr(else_expr, env) }
        }
        Expr::Discrete { cases, default } => {
            for c in cases {
                if eval_expr(&c.cond, env).as_bool() {
                    return eval_expr(&c.value, env);
                }
            }
            eval_expr(default, env)
        }
    }
}

fn values_equal(l: &Value, r: &Value) -> bool {
    match (l, r) {
        (Value::Text(a), Value::Text(b)) => a == b,
        (Value::Bool(a), Value::Bool(b)) => a == b,
        _ => (l.as_f64() - r.as_f64()).abs() < 1e-9,
    }
}

fn eval_binary(op: BinOp, l: &Value, r: &Value) -> Value {
    match op {
        BinOp::Eq => Value::Bool(values_equal(l, r)),
        BinOp::Ne => Value::Bool(!values_equal(l, r)),
        BinOp::Add => Value::Number(l.as_f64() + r.as_f64()),
        BinOp::Sub => Value::Number(l.as_f64() - r.as_f64()),
        BinOp::Mul => Value::Number(l.as_f64() * r.as_f64()),
        BinOp::Div => {
            let d = r.as_f64();
            Value::Number(if d.abs() < 1e-12 { 0.0 } else { l.as_f64() / d })
        }
        BinOp::Mod => {
            let d = r.as_f64();
            Value::Number(if d.abs() < 1e-12 { 0.0 } else { l.as_f64() % d })
        }
        BinOp::Lt => Value::Bool(l.as_f64() < r.as_f64()),
        BinOp::Le => Value::Bool(l.as_f64() <= r.as_f64()),
        BinOp::Gt => Value::Bool(l.as_f64() > r.as_f64()),
        BinOp::Ge => Value::Bool(l.as_f64() >= r.as_f64()),
        BinOp::And | BinOp::Or => unreachable!(),
    }
}

fn eval_call(func: FuncOp, args: &[Expr], env: &HashMap<String, Value>) -> Value {
    let vals: Vec<f64> = args.iter().map(|a| eval_expr(a, env).as_f64()).collect();
    let res = match func {
        FuncOp::Min => vals.into_iter().reduce(f64::min).unwrap_or(0.0),
        FuncOp::Max => vals.into_iter().reduce(f64::max).unwrap_or(0.0),
        FuncOp::Abs => vals.first().copied().unwrap_or(0.0).abs(),
        FuncOp::Floor => vals.first().copied().unwrap_or(0.0).floor(),
        FuncOp::Ceil => vals.first().copied().unwrap_or(0.0).ceil(),
        FuncOp::Round => vals.first().copied().unwrap_or(0.0).round(),
    };
    Value::Number(res)
}
