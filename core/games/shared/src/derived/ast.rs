use serde::Serialize;

/// Runtime value produced by raw or derived observations.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub enum Value {
    Number(f64),
    Bool(bool),
    Text(String),
}

impl Value {
    pub fn as_f64(&self) -> f64 {
        match self {
            Self::Number(n) => if n.is_finite() { *n } else { 0.0 },
            Self::Bool(b) => if *b { 1.0 } else { 0.0 },
            Self::Text(s) => s.parse::<f64>().unwrap_or(0.0),
        }
    }

    pub fn as_bool(&self) -> bool {
        match self {
            Self::Bool(b) => *b,
            Self::Number(n) => *n != 0.0 && n.is_finite(),
            Self::Text(s) => !s.is_empty() && s != "false" && s != "0",
        }
    }

    pub fn to_key_part(&self) -> String {
        match self {
            Self::Text(s) => s.clone(),
            Self::Bool(b) => if *b { "1".into() } else { "0".into() },
            Self::Number(n) => {
                if (n.fract()).abs() < 1e-9 { format!("{}", *n as i64) } else { format!("{n:.4}") }
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnaryOp { Neg, Not }

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BinOp { Add, Sub, Mul, Div, Mod, Eq, Ne, Lt, Le, Gt, Ge, And, Or }

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FuncOp { Min, Max, Abs, Floor, Ceil, Round }

#[derive(Debug, Clone)]
pub struct DiscreteCase {
    pub cond: Expr,
    pub value: Expr,
}

#[derive(Debug, Clone)]
pub enum Expr {
    Lit(Value),
    Var(String),
    Unary { op: UnaryOp, expr: Box<Expr> },
    Binary { op: BinOp, left: Box<Expr>, right: Box<Expr> },
    Call { func: FuncOp, args: Vec<Expr> },
    Ternary { cond: Box<Expr>, then_expr: Box<Expr>, else_expr: Box<Expr> },
    Discrete { cases: Vec<DiscreteCase>, default: Box<Expr> },
}

impl Expr {
    /// Collects all identifier names referenced anywhere in this expression AST.
    pub fn collect_vars(&self, out: &mut Vec<String>) {
        match self {
            Self::Lit(_) => {}
            Self::Var(name) => out.push(name.clone()),
            Self::Unary { expr, .. } => expr.collect_vars(out),
            Self::Binary { left, right, .. } => {
                left.collect_vars(out);
                right.collect_vars(out);
            }
            Self::Call { args, .. } => {
                for a in args {
                    a.collect_vars(out);
                }
            }
            Self::Ternary { cond, then_expr, else_expr } => {
                cond.collect_vars(out);
                then_expr.collect_vars(out);
                else_expr.collect_vars(out);
            }
            Self::Discrete { cases, default } => {
                for c in cases {
                    c.cond.collect_vars(out);
                    c.value.collect_vars(out);
                }
                default.collect_vars(out);
            }
        }
    }
}
