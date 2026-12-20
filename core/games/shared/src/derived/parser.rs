use crate::derived::ast::{BinOp, Expr, FuncOp, UnaryOp, Value};
use crate::derived::lexer::{Token, tokenize};

struct Parser { tokens: Vec<Token>, pos: usize }

impl Parser {
    fn peek(&self) -> Option<&Token> { self.tokens.get(self.pos) }
    fn next(&mut self) -> Option<Token> { self.tokens.get(self.pos).cloned().inspect(|_| self.pos += 1) }
    fn eat(&mut self, expected: &Token) -> bool {
        if self.peek() == Some(expected) { self.pos += 1; true } else { false }
    }

    fn parse_ternary(&mut self) -> Result<Expr, String> {
        let cond = self.parse_or()?;
        if !self.eat(&Token::Question) { return Ok(cond); }
        let then_expr = self.parse_ternary()?;
        if !self.eat(&Token::Colon) { return Err("Expected ':' in ternary".into()); }
        Ok(Expr::Ternary { cond: Box::new(cond), then_expr: Box::new(then_expr), else_expr: Box::new(self.parse_ternary()?) })
    }

    fn parse_left(
        &mut self,
        next_level: fn(&mut Self) -> Result<Expr, String>,
        match_op: fn(&Token) -> Option<BinOp>,
    ) -> Result<Expr, String> {
        let mut left = next_level(self)?;
        while let Some(op) = self.peek().and_then(match_op) {
            self.pos += 1;
            left = Expr::Binary { op, left: Box::new(left), right: Box::new(next_level(self)?) };
        }
        Ok(left)
    }

    fn parse_or(&mut self) -> Result<Expr, String> {
        self.parse_left(Self::parse_and, |t| matches!(t, Token::OrOr).then_some(BinOp::Or))
    }
    fn parse_and(&mut self) -> Result<Expr, String> {
        self.parse_left(Self::parse_eq, |t| matches!(t, Token::AndAnd).then_some(BinOp::And))
    }
    fn parse_eq(&mut self) -> Result<Expr, String> {
        self.parse_left(Self::parse_cmp, |t| match t { Token::EqEq => Some(BinOp::Eq), Token::BangEq => Some(BinOp::Ne), _ => None })
    }
    fn parse_cmp(&mut self) -> Result<Expr, String> {
        self.parse_left(Self::parse_add, |t| match t {
            Token::Lt => Some(BinOp::Lt), Token::Le => Some(BinOp::Le),
            Token::Gt => Some(BinOp::Gt), Token::Ge => Some(BinOp::Ge), _ => None,
        })
    }
    fn parse_add(&mut self) -> Result<Expr, String> {
        self.parse_left(Self::parse_mul, |t| match t { Token::Plus => Some(BinOp::Add), Token::Minus => Some(BinOp::Sub), _ => None })
    }
    fn parse_mul(&mut self) -> Result<Expr, String> {
        self.parse_left(Self::parse_unary, |t| match t {
            Token::Star => Some(BinOp::Mul), Token::Slash => Some(BinOp::Div), Token::Percent => Some(BinOp::Mod), _ => None,
        })
    }

    fn parse_unary(&mut self) -> Result<Expr, String> {
        if self.eat(&Token::Minus) { return Ok(Expr::Unary { op: UnaryOp::Neg, expr: Box::new(self.parse_unary()?) }); }
        if self.eat(&Token::Bang) { return Ok(Expr::Unary { op: UnaryOp::Not, expr: Box::new(self.parse_unary()?) }); }
        match self.next() {
            Some(Token::Num(n)) => Ok(Expr::Lit(Value::Number(n))),
            Some(Token::Bool(b)) => Ok(Expr::Lit(Value::Bool(b))),
            Some(Token::Str(s)) => Ok(Expr::Lit(Value::Text(s))),
            Some(Token::Ident(name)) if self.eat(&Token::LParen) => self.parse_call(&name),
            Some(Token::Ident(name)) => Ok(Expr::Var(name)),
            Some(Token::LParen) => {
                let expr = self.parse_ternary()?;
                if !self.eat(&Token::RParen) { return Err("Missing ')'".into()); }
                Ok(expr)
            }
            other => Err(format!("Unexpected token {other:?}")),
        }
    }

    fn parse_call(&mut self, name: &str) -> Result<Expr, String> {
        let func = match name {
            "min" => FuncOp::Min, "max" => FuncOp::Max, "abs" => FuncOp::Abs,
            "floor" => FuncOp::Floor, "ceil" => FuncOp::Ceil, "round" => FuncOp::Round,
            _ => return Err(format!("Unknown function '{name}'")),
        };
        let mut args = Vec::new();
        if !self.eat(&Token::RParen) {
            loop {
                args.push(self.parse_ternary()?);
                if self.eat(&Token::RParen) { break; }
                if !self.eat(&Token::Comma) { return Err("Expected ',' or ')'".into()); }
            }
        }
        Ok(Expr::Call { func, args })
    }
}

pub fn parse_expr(src: &str) -> Result<Expr, String> {
    let mut p = Parser { tokens: tokenize(src)?, pos: 0 };
    let expr = p.parse_ternary()?;
    if p.pos < p.tokens.len() { return Err(format!("Unexpected token {:?}", p.tokens[p.pos])); }
    Ok(expr)
}
