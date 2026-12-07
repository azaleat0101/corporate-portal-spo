from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from app.api.common import DB, Paging, commit, find, paginate
from app.core.security import Actor, Manager
from app.models.portal import Comment, News
from app.schemas.portal import (
    CommentCard,
    CommentInput,
    EntityId,
    NewsCard,
    NewsDetail,
    NewsInput,
    Page,
)

router = APIRouter(tags=["News and comments"])


def news_card(news, count):
    return NewsCard(
        id=news.id,
        title=news.title,
        content=news.content,
        author_id=news.author_id,
        author_name=news.author.full_name,
        created_at=news.created_at,
        updated_at=news.updated_at,
        comments_count=count,
    )


def comment_card(comment):
    return CommentCard(
        id=comment.id,
        news_id=comment.news_id,
        author_id=comment.author_id,
        author_name=comment.author.full_name,
        content=comment.content,
        created_at=comment.created_at,
    )


def comments_for(db, news_id):
    return [
        comment_card(item)
        for item in db.scalars(
            select(Comment)
            .where(Comment.news_id == news_id)
            .order_by(Comment.created_at, Comment.id),
        )
    ]


@router.get("/news")
def list_news(db: DB, _: Actor, paging: Paging) -> Page[NewsCard]:
    statement = select(News).order_by(News.created_at.desc(), News.id.desc())
    page = paginate(db, statement, paging, lambda item: news_card(item, 0))
    counts = dict(
        db.execute(
            select(Comment.news_id, func.count())
            .where(
                Comment.news_id.in_([item.id for item in page.items]),
            )
            .group_by(Comment.news_id),
        ).all()
    )
    for item in page.items:
        item.comments_count = counts.get(item.id, 0)
    return page


@router.post("/news", status_code=201)
def create_news(body: NewsInput, db: DB, user: Manager) -> NewsDetail:
    item = News(**body.model_dump(), author=user)
    db.add(item)
    commit(db)
    return NewsDetail(**news_card(item, 0).model_dump(), comments=[])


@router.get("/news/{news_id}")
def news_detail(news_id: EntityId, db: DB, _: Actor) -> NewsDetail:
    item = find(db, News, news_id, "Новость не найдена")
    comments = comments_for(db, news_id)
    return NewsDetail(**news_card(item, len(comments)).model_dump(), comments=comments)


@router.patch("/news/{news_id}")
def update_news(
    news_id: EntityId, body: NewsInput, db: DB, actor: Manager
) -> NewsDetail:
    item = find(db, News, news_id, "Новость не найдена")
    item.title = body.title
    item.content = body.content
    commit(db)
    return news_detail(news_id, db, actor)


@router.delete("/news/{news_id}", status_code=204)
def delete_news(news_id: EntityId, db: DB, _: Manager) -> None:
    db.delete(find(db, News, news_id, "Новость не найдена"))
    commit(db)


@router.get("/news/{news_id}/comments")
def list_comments(news_id: EntityId, db: DB, _: Actor) -> list[CommentCard]:
    find(db, News, news_id, "Новость не найдена")
    return comments_for(db, news_id)


@router.post("/news/{news_id}/comments", status_code=201)
def create_comment(
    news_id: EntityId, body: CommentInput, db: DB, actor: Actor
) -> CommentCard:
    find(db, News, news_id, "Новость не найдена")
    item = Comment(news_id=news_id, content=body.content, author=actor)
    db.add(item)
    commit(db)
    return comment_card(item)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(comment_id: EntityId, db: DB, actor: Actor) -> None:
    item = find(db, Comment, comment_id, "Комментарий не найден")
    if item.author_id != actor.id and actor.role.name != "admin":
        raise HTTPException(403, "Удалять комментарий может автор или администратор")
    db.delete(item)
    commit(db)
