package kr.co.plani.sysncinsight.api.tools.yebigunhelper;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** 로컬 단독 실행용 진입점. 싱크인사이트에 병합할 때는 플랫폼 애플리케이션이 이 패키지를 스캔하므로 이 파일은 넣지 않는다. */
@SpringBootApplication
public class YebigunHelperApplication {

    public static void main(String[] args) {
        SpringApplication.run(YebigunHelperApplication.class, args);
    }
}
