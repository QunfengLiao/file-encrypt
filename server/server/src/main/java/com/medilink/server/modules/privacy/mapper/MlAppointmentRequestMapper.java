package com.medilink.server.modules.privacy.mapper;

import com.medilink.server.modules.privacy.entity.MlAppointmentRequest;
import com.medilink.server.modules.privacy.vo.AppointmentNoticeVO;
import com.medilink.server.modules.user.admin.VO.UserInfoVO;
import java.util.List;
import java.util.Map;
import org.apache.ibatis.annotations.Param;

public interface MlAppointmentRequestMapper {
    void insert(MlAppointmentRequest request);
    MlAppointmentRequest lock(@Param("id") long id);
    MlAppointmentRequest byRef(@Param("actor") long actor, @Param("ref") String ref);
    boolean hasPending(@Param("doctor") long doctor, @Param("hospital") String hospital);
    void rejectPending(@Param("doctor") long doctor, @Param("reason") String reason);
    MlAppointmentRequest result(@Param("id") long id);
    List<AppointmentNoticeVO> notices(@Param("actor") long actor, @Param("offset") long offset);
    List<MlAppointmentRequest> list(@Param("doctor") Long doctor, @Param("hospitals") List<String> hospitals,
                                    @Param("queue") String queue, @Param("offset") long offset);
    List<UserInfoVO> members(@Param("hospital") String hospital, @Param("keyword") String keyword, @Param("offset") long offset);
    long countMembers(@Param("hospital") String hospital);
    Map<String,Object> inboxCounts(@Param("hospitals") List<String> hospitals);
    void decide(@Param("id") long id, @Param("actor") long actor, @Param("status") String status,
                @Param("reason") String reason, @Param("keyNo") Long keyNo, @Param("disabled") boolean disabled);
}
