use crate::derived::ast::{DiscreteCase, Expr, Value};
use crate::derived::parser::parse_expr;
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum LiteralSpec {
    Bool(bool),
    Number(f64),
    Text(String),
}

impl LiteralSpec {
    fn into_expr(self) -> Expr {
        match self {
            Self::Bool(b) => Expr::Lit(Value::Bool(b)),
            Self::Number(n) => Expr::Lit(Value::Number(n)),
            Self::Text(s) => Expr::Lit(Value::Text(s)),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct DiscreteCaseSpec {
    pub when: String,
    pub value: LiteralSpec,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DiscreteSpec {
    pub discrete: Vec<DiscreteCaseSpec>,
    pub default: LiteralSpec,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum ExprSpec {
    Discrete(DiscreteSpec),
    Expr(String),
    Bool(bool),
    Number(f64),
}

impl ExprSpec {
    pub fn compile(self) -> Result<Expr, String> {
        match self {
            Self::Expr(s) => parse_expr(&s),
            Self::Bool(b) => Ok(Expr::Lit(Value::Bool(b))),
            Self::Number(n) => Ok(Expr::Lit(Value::Number(n))),
            Self::Discrete(d) => {
                let mut cases = Vec::with_capacity(d.discrete.len());
                for c in d.discrete {
                    cases.push(DiscreteCase { cond: parse_expr(&c.when)?, value: c.value.into_expr() });
                }
                Ok(Expr::Discrete { cases, default: Box::new(d.default.into_expr()) })
            }
        }
    }
}
