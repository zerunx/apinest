package member

import (
	"context"

	"nest-api/app/workspace"
	"nest-api/internal/database"
	"nest-api/internal/ent"
	"nest-api/internal/ent/workspacemember"
	"nest-api/internal/utils"
	bizerr "nest-api/pkg/errors"
)

type Service struct{}

func (Service) List(ctx context.Context, userID int64, params ListRequest) ([]Item, error) {
	if _, err := workspace.Require(ctx, userID, params.WorkspaceID, workspace.ActionMemberRead); err != nil {
		return nil, err
	}

	members, err := database.DB.WorkspaceMember.
		Query().
		Where(
			workspacemember.WorkspaceIDEQ(params.WorkspaceID),
			workspacemember.HasUser(),
		).
		WithUser().
		Order(ent.Asc(workspacemember.FieldID)).
		All(ctx)
	if err != nil {
		return nil, err
	}

	items := make([]Item, 0, len(members))
	for _, m := range members {
		u := m.Edges.User
		if u == nil {
			continue
		}
		items = append(items, Item{
			ID:        m.ID,
			UserID:    m.UserID,
			Role:      m.Role,
			CreatedAt: m.CreatedAt.Format(utils.DateTimeFormat),
			Name:      u.Name,
			Account:   u.Account,
			Avatar:    u.Avatar,
		})
	}
	return items, nil
}

func (Service) Update(ctx context.Context, userID int64, params UpdateRequest) error {
	if _, err := workspace.Require(ctx, userID, params.WorkspaceID, workspace.ActionMemberUpdateRole); err != nil {
		return err
	}

	target, err := database.DB.WorkspaceMember.
		Query().
		Where(
			workspacemember.IDEQ(params.MemberID),
			workspacemember.WorkspaceIDEQ(params.WorkspaceID),
		).
		Only(ctx)
	if err != nil {
		if ent.IsNotFound(err) {
			return bizerr.New("memberNotFound", "member not found")
		}
		return err
	}
	if target.Role == workspace.RoleOwner {
		return bizerr.New("ownerRoleLocked", "cannot change the owner role")
	}

	_, err = database.DB.WorkspaceMember.
		UpdateOneID(params.MemberID).
		SetRole(params.Role).
		Save(ctx)
	return err
}

func (Service) Delete(ctx context.Context, userID int64, params DeleteRequest) error {
	if _, err := workspace.Require(ctx, userID, params.WorkspaceID, workspace.ActionMemberRemove); err != nil {
		return err
	}

	target, err := database.DB.WorkspaceMember.
		Query().
		Where(
			workspacemember.IDEQ(params.MemberID),
			workspacemember.WorkspaceIDEQ(params.WorkspaceID),
		).
		Only(ctx)
	if err != nil {
		if ent.IsNotFound(err) {
			return bizerr.New("memberNotFound", "member not found")
		}
		return err
	}
	if target.Role == workspace.RoleOwner {
		return bizerr.New("cannotRemoveOwner", "cannot remove the owner")
	}

	return database.DB.WorkspaceMember.DeleteOneID(params.MemberID).Exec(ctx)
}
