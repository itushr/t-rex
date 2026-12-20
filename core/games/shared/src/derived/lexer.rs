#[derive(Debug, Clone, PartialEq)]
pub enum Token {
    Num(f64),
    Bool(bool),
    Str(String),
    Ident(String),
    Plus, Minus, Star, Slash, Percent,
    EqEq, BangEq, Lt, Le, Gt, Ge,
    AndAnd, OrOr, Bang,
    Question, Colon, Comma, LParen, RParen,
}

pub fn tokenize(src: &str) -> Result<Vec<Token>, String> {
    let bytes = src.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let b = bytes[i];
        if b.is_ascii_whitespace() { i += 1; continue; }
        if b.is_ascii_digit() || (b == b'.' && i + 1 < bytes.len() && bytes[i + 1].is_ascii_digit()) {
            let start = i;
            while i < bytes.len() && (bytes[i].is_ascii_digit() || bytes[i] == b'.') { i += 1; }
            let n: f64 = src[start..i].parse().map_err(|_| format!("Invalid number '{}'", &src[start..i]))?;
            out.push(Token::Num(n));
            continue;
        }
        if b == b'"' || b == b'\'' {
            let quote = b;
            i += 1;
            let start = i;
            while i < bytes.len() && bytes[i] != quote { i += 1; }
            if i >= bytes.len() { return Err("Unterminated string literal".into()); }
            out.push(Token::Str(src[start..i].to_string()));
            i += 1;
            continue;
        }
        if b.is_ascii_alphabetic() || b == b'_' {
            let start = i;
            while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') { i += 1; }
            let tok = match &src[start..i] {
                "true" => Token::Bool(true),
                "false" => Token::Bool(false),
                "and" => Token::AndAnd,
                "or" => Token::OrOr,
                "not" => Token::Bang,
                id => Token::Ident(id.to_string()),
            };
            out.push(tok);
            continue;
        }
        let next = bytes.get(i + 1).copied();
        let (tok, step) = match (b, next) {
            (b'=', Some(b'=')) => (Token::EqEq, 2),
            (b'!', Some(b'=')) => (Token::BangEq, 2),
            (b'<', Some(b'=')) => (Token::Le, 2),
            (b'>', Some(b'=')) => (Token::Ge, 2),
            (b'&', Some(b'&')) => (Token::AndAnd, 2),
            (b'|', Some(b'|')) => (Token::OrOr, 2),
            (b'+', _) => (Token::Plus, 1),
            (b'-', _) => (Token::Minus, 1),
            (b'*', _) => (Token::Star, 1),
            (b'/', _) => (Token::Slash, 1),
            (b'%', _) => (Token::Percent, 1),
            (b'<', _) => (Token::Lt, 1),
            (b'>', _) => (Token::Gt, 1),
            (b'!', _) => (Token::Bang, 1),
            (b'?', _) => (Token::Question, 1),
            (b':', _) => (Token::Colon, 1),
            (b',', _) => (Token::Comma, 1),
            (b'(', _) => (Token::LParen, 1),
            (b')', _) => (Token::RParen, 1),
            _ => return Err(format!("Unexpected character '{}' in expression", b as char)),
        };
        out.push(tok);
        i += step;
    }
    Ok(out)
}
